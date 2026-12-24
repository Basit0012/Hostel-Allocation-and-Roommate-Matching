"""
API Applications & Campus Summary Views.
"""
from django.core.exceptions import ValidationError
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.http import require_GET, require_POST

from apps.accounts.models import Role
from apps.applications.models import AccommodationCycle, HostelApplication, ApplicationStatus
from apps.applications.services.submission import OPEN_STATUSES, close_application, submit_hostel_application
from apps.audit.services import record_action
from apps.hostels.models import Hostel, Room, Bed, BedStatus
from .utils import error_text, number, parse_json_object


def _require_student(request):
    if not request.user.is_authenticated:
        return None, JsonResponse({'error': 'Authentication required.'}, status=401)
    if request.user.role != Role.STUDENT or not hasattr(request.user, 'student_profile'):
        return None, JsonResponse({'error': 'Student account required.'}, status=403)
    return request.user.student_profile, None


def _as_id(value):
    """Positive integer id from JSON, or None when the value is not one."""
    if isinstance(value, bool):
        return None
    try:
        value = int(value)
    except (TypeError, ValueError, OverflowError):
        return None
    return value if 0 < value < 2**63 else None


def _is_open(cycle):
    return cycle.application_start <= timezone.now() <= cycle.application_end


def applications_api_view(request):
    """GET user applications and POST submit new application."""
    student, error_resp = _require_student(request)
    if error_resp:
        return error_resp

    active_cycle = AccommodationCycle.objects.filter(is_active=True).first()

    if request.method == 'GET':
        apps = HostelApplication.objects.filter(student=student).select_related(
            'cycle', 'reviewed_by'
        ).prefetch_related('choices', 'choices__hostel', 'choices__room').order_by('-submitted_at')

        apps_data = []
        for a in apps:
            choices_data = []
            for c in a.choices.all().order_by('priority'):
                room_info = None
                if c.room:
                    room_info = {
                        'id': c.room.id,
                        'room_number': c.room.room_number,
                        'capacity': c.room.capacity,
                        'is_ac': c.room.is_air_conditioned,
                        'category': c.room.category,
                        'standard_fee': number(c.room.standard_fee),
                    }
                choices_data.append({
                    'id': c.id,
                    'priority': c.priority,
                    'hostel_id': c.hostel.id,
                    'hostel_name': c.hostel.name,
                    'hostel_code': c.hostel.code,
                    'room': room_info,
                })

            apps_data.append({
                'id': a.id,
                'cycle_name': a.cycle.name,
                'academic_year': a.cycle.academic_year,
                'status': a.status,
                'status_display': a.get_status_display(),
                'submitted_at': a.submitted_at.isoformat(),
                'reviewed_at': a.reviewed_at.isoformat() if a.reviewed_at else None,
                'review_notes': a.review_notes,
                'can_withdraw': a.status in OPEN_STATUSES,
                'choices': choices_data,
            })

        active_cycle_data = None
        if active_cycle:
            active_cycle_data = {
                'id': active_cycle.id,
                'name': active_cycle.name,
                'academic_year': active_cycle.academic_year,
                'semester': active_cycle.semester,
                'start_date': active_cycle.application_start.isoformat(),
                'end_date': active_cycle.application_end.isoformat(),
                'is_active': active_cycle.is_active,
                'is_open': _is_open(active_cycle),
            }

        return JsonResponse({
            'active_cycle': active_cycle_data,
            'applications': apps_data,
        })

    elif request.method == 'POST':
        if not active_cycle:
            return JsonResponse({'error': 'There is no active accommodation cycle for submissions.'}, status=400)

        if not _is_open(active_cycle):
            if timezone.now() < active_cycle.application_start:
                opens = timezone.localtime(active_cycle.application_start).strftime('%d %b %Y')
                return JsonResponse({'error': f'Applications for {active_cycle.name} open on {opens}.'}, status=400)
            closed = timezone.localtime(active_cycle.application_end).strftime('%d %b %Y')
            return JsonResponse({'error': f'Applications for {active_cycle.name} closed on {closed}.'}, status=400)

        choices_input = parse_json_object(request).get('choices')
        if not choices_input or not isinstance(choices_input, list):
            return JsonResponse({'error': 'You must provide at least one prioritized hostel choice.'}, status=400)

        choices_data = []
        for item in choices_input:
            if not isinstance(item, dict):
                return JsonResponse({'error': 'Each choice must name a hostel and a priority.'}, status=400)

            hostel = Hostel.objects.filter(pk=_as_id(item.get('hostel_id'))).first()
            if not hostel:
                return JsonResponse({'error': 'One of the selected hostels does not exist.'}, status=400)

            room = None
            if item.get('room_id'):
                room = Room.objects.select_related('floor__block').filter(pk=_as_id(item['room_id'])).first()
                if not room:
                    return JsonResponse({'error': 'One of the selected rooms does not exist.'}, status=400)

            choices_data.append({
                'priority': _as_id(item.get('priority')),
                'hostel': hostel,
                'room': room,
            })

        try:
            app = submit_hostel_application(student, active_cycle, choices_data)
            return JsonResponse({
                'success': True,
                'message': 'Hostel application submitted successfully!',
                'application_id': app.id,
                'status': app.status,
            }, status=201)
        except ValidationError as e:
            msg = error_text(e)
            return JsonResponse({'error': msg}, status=400)

    return JsonResponse({'error': 'Method not allowed.'}, status=405)


@require_POST
def application_withdraw_view(request, pk):
    """A student takes back their own application while no bed has been assigned."""
    student, error_resp = _require_student(request)
    if error_resp:
        return error_resp

    application = get_object_or_404(HostelApplication, pk=pk, student=student)
    try:
        application = close_application(
            application.pk, ApplicationStatus.CANCELLED, request.user, 'Withdrawn by the student.')
    except ValidationError as e:
        return JsonResponse({'error': error_text(e)}, status=400)
    record_action(request, 'APPLICATION_WITHDRAWN', application, student_id=student.student_id)
    return JsonResponse({'message': 'Your application is withdrawn.', 'status': application.status})


@require_GET
def dashboard_summary_view(request):
    """
    High-level platform figures and personal dashboard metrics.
    """
    total_hostels = Hostel.objects.count()
    total_rooms = Room.objects.count()
    total_beds = Bed.objects.count()
    vacant_beds = Bed.objects.filter(status=BedStatus.VACANT).count()
    occupied_beds = Bed.objects.filter(status=BedStatus.OCCUPIED).count()
    active_cycle = AccommodationCycle.objects.filter(is_active=True).first()

    occupancy_rate = round((occupied_beds / total_beds * 100), 1) if total_beds > 0 else 0

    data = {
        'campus': {
            'total_hostels': total_hostels,
            'total_rooms': total_rooms,
            'total_beds': total_beds,
            'vacant_beds': vacant_beds,
            'occupied_beds': occupied_beds,
            'occupancy_rate': occupancy_rate,
            'active_cycle_name': active_cycle.name if active_cycle else 'No Active Cycle',
        }
    }

    if request.user.is_authenticated:
        if request.user.role == Role.STUDENT and hasattr(request.user, 'student_profile'):
            student = request.user.student_profile
            latest_app = HostelApplication.objects.filter(student=student).select_related('cycle').order_by('-submitted_at').first()
            allocation = student.allocations.filter(is_active=True).select_related('bed', 'bed__room', 'bed__room__floor__block__hostel').first()

            data['student_status'] = {
                'has_active_application': latest_app is not None and latest_app.status not in (
                    ApplicationStatus.REJECTED, ApplicationStatus.CANCELLED,
                ),
                'latest_app_status': latest_app.status if latest_app else None,
                'latest_app_status_display': latest_app.get_status_display() if latest_app else None,
                'has_allocation': allocation is not None,
                'allocated_hostel': allocation.bed.room.floor.block.hostel.name if allocation else None,
                'allocated_room': allocation.bed.room.room_number if allocation else None,
                'allocated_bed': allocation.bed.bed_identifier if allocation else None,
            }

    return JsonResponse(data)
