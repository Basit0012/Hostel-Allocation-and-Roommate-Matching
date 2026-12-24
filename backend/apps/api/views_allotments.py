"""
Bed allotment API for the hostel office.

Administrators may allot any bed. Wardens need delegated approval authority
(WardenAssignment.can_approve_allocation) and may only allot beds in those hostels.
"""
from django.core.exceptions import ValidationError
from django.db import transaction
from django.http import JsonResponse
from django.utils.dateparse import parse_date
from django.views.decorators.http import require_GET, require_POST

from apps.accounts.models import Role
from apps.allocations.models import Allocation
from apps.allocations.services.engine import allocate_individual_student, allocate_roommate_group
from apps.applications.models import AccommodationCycle, ApplicationStatus, HostelApplication
from apps.applications.services.submission import OPEN_STATUSES, close_application
from apps.audit.services import record_action
from apps.hostels.models import WardenAssignment
from apps.notifications.services.dispatcher import notify_bed_allocated, notify_waitlisted
from apps.roommates.models import RoommateGroup
from .utils import error_text, parse_json_object, text_field

LIST_LIMIT = 50


def _require_staff(request):
    user = request.user
    if not user.is_authenticated:
        return JsonResponse({'error': 'Authentication required.'}, status=401)
    if not (user.is_superuser or user.role in (Role.WARDEN, Role.ADMIN)):
        return JsonResponse({'error': 'Only hostel staff can do this.'}, status=403)
    return None


def _assignable_hostel_ids(user):
    """Hostels whose beds this person may allot; None means every hostel."""
    if user.is_superuser or user.role == Role.ADMIN:
        return None
    return set(WardenAssignment.objects.filter(
        user=user, is_active=True, can_approve_allocation=True,
    ).values_list('hostel_id', flat=True))


def _waiting_applications(hostel_ids):
    applications = HostelApplication.objects.filter(
        cycle__is_active=True, status__in=OPEN_STATUSES,
    ).exclude(student__in=Allocation.objects.filter(is_active=True).values('student_id'))
    if hostel_ids is not None:
        applications = applications.filter(choices__hostel_id__in=hostel_ids)
    return applications.distinct()


def _group_to_allot(student, cycle):
    """The student's roommate group, while none of its members has a bed yet."""
    group = RoommateGroup.objects.filter(cycle=cycle, members__student=student).select_related(
        'target_room__floor__block__hostel',
    ).first()
    if not group:
        return None
    student_ids = list(group.members.values_list('student_id', flat=True))
    if len(student_ids) < 2 or Allocation.objects.filter(student_id__in=student_ids, is_active=True).exists():
        return None
    return group


@require_GET
def allotment_list_view(request):
    """Applications of the active cycle that still wait for a bed, oldest first."""
    if error := _require_staff(request):
        return error

    hostel_ids = _assignable_hostel_ids(request.user)
    if hostel_ids is not None and not hostel_ids:
        return JsonResponse({'can_assign': False, 'total': 0, 'applications': [], 'default_dates': None})

    waiting = _waiting_applications(hostel_ids)
    rows = []
    for application in waiting.select_related('student__registry', 'cycle').prefetch_related(
        'choices__hostel', 'choices__room',
    ).order_by('submitted_at', 'id')[:LIST_LIMIT]:
        group = _group_to_allot(application.student, application.cycle)
        rows.append({
            'id': application.id,
            'student_id': application.student.student_id,
            'student_name': application.student.registry.full_name,
            'status': application.status,
            'status_display': application.get_status_display(),
            'submitted_at': application.submitted_at.isoformat(),
            'choices': [
                {
                    'priority': choice.priority,
                    'hostel_code': choice.hostel.code,
                    'room_number': choice.room.room_number if choice.room else None,
                }
                for choice in sorted(application.choices.all(), key=lambda c: c.priority)
            ],
            'group': {
                'hostel_code': group.target_room.floor.block.hostel.code,
                'room_number': group.target_room.room_number,
                'members': [
                    member.student.registry.full_name
                    for member in group.members.select_related('student__registry').order_by('joined_at')
                ],
            } if group else None,
        })

    cycle = AccommodationCycle.objects.filter(is_active=True).first()
    latest = Allocation.objects.filter(cycle=cycle).order_by('-created_at').first() if cycle else None
    return JsonResponse({
        'can_assign': True,
        'total': waiting.count(),
        'applications': rows,
        # The stay used last time in this cycle, so it does not have to be typed again.
        'default_dates': {
            'start_date': latest.start_date.isoformat(),
            'end_date': latest.end_date.isoformat(),
        } if latest else None,
    })


def _date_field(body, name):
    value = body.get(name)
    try:
        return parse_date(value) if isinstance(value, str) else None
    except ValueError:
        return None


@require_POST
def allotment_assign_view(request, pk):
    """
    Allot a bed for one application. A roommate group is allotted together, in its agreed room.
    """
    if error := _require_staff(request):
        return error

    hostel_ids = _assignable_hostel_ids(request.user)
    if hostel_ids is not None and not hostel_ids:
        return JsonResponse({'error': 'Your account cannot allot beds. The hostel office does this.'}, status=403)

    body = parse_json_object(request)
    start_date, end_date = _date_field(body, 'start_date'), _date_field(body, 'end_date')
    if not start_date or not end_date:
        return JsonResponse({'error': 'Enter the first and last day of the stay.'}, status=400)
    if end_date <= start_date:
        return JsonResponse({'error': 'The last day must be after the first day.'}, status=400)

    if not _waiting_applications(hostel_ids).filter(pk=pk).exists():
        return JsonResponse({'error': 'This application is not waiting for a bed. Reload the page.'}, status=404)

    try:
        with transaction.atomic():
            # Two people allotting the same application at once are handled one after the other.
            application = HostelApplication.objects.select_for_update().get(pk=pk)
            was_waitlisted = application.status == ApplicationStatus.WAITLISTED
            group = _group_to_allot(application.student, application.cycle)
            if group:
                allocations = allocate_roommate_group(group, request.user, start_date, end_date)
            else:
                allocation = allocate_individual_student(application, request.user, start_date, end_date)
                allocations = [allocation] if allocation else []

            # The engine walks through all choices, so check where the bed actually is.
            for allocation in allocations:
                hostel = allocation.bed.room.floor.block.hostel
                if hostel_ids is not None and hostel.pk not in hostel_ids:
                    raise ValidationError(
                        f'The next free bed for this student is in {hostel.code}, which is not one of your hostels. '
                        f'Ask the hostel office to allot it.'
                    )
    except ValidationError as exc:
        return JsonResponse({'error': error_text(exc)}, status=400)

    if not allocations:
        if not was_waitlisted:
            application.refresh_from_db()
            record_action(request, 'APPLICATION_WAITLISTED', application, student_id=application.student.student_id)
            notify_waitlisted(application)
        return JsonResponse({
            'allotted': [],
            'message': 'No bed is free in any of the chosen hostels. The application is on the waiting list.',
        })

    for allocation in allocations:
        room = allocation.bed.room
        record_action(
            request, 'BED_ALLOTTED', allocation, student_id=allocation.student.student_id,
            hostel=room.floor.block.hostel.code, room=room.room_number, bed=allocation.bed.bed_identifier,
        )
        notify_bed_allocated(allocation)

    beds = [
        {
            'student_name': a.student.registry.full_name,
            'hostel_code': a.bed.room.floor.block.hostel.code,
            'room_number': a.bed.room.room_number,
            'bed_identifier': a.bed.bed_identifier,
        }
        for a in allocations
    ]
    return JsonResponse({
        'allotted': beds,
        'message': ' '.join(
            f"{b['student_name']} has {b['hostel_code']}, room {b['room_number']}, bed {b['bed_identifier']}."
            for b in beds
        ),
    })


@require_POST
def allotment_reject_view(request, pk):
    """Reject a waiting application, with a reason the student can read."""
    if error := _require_staff(request):
        return error

    hostel_ids = _assignable_hostel_ids(request.user)
    if hostel_ids is not None and not hostel_ids:
        return JsonResponse({'error': 'Your account cannot decide applications. The hostel office does this.'}, status=403)

    reason = text_field(parse_json_object(request), 'reason')
    if not reason:
        return JsonResponse({'error': 'Enter a reason. The student will see it.'}, status=400)

    application = _waiting_applications(hostel_ids).filter(pk=pk).first()
    if not application:
        return JsonResponse({'error': 'This application is not waiting for a bed. Reload the page.'}, status=404)
    if hostel_ids is not None and application.choices.exclude(hostel_id__in=hostel_ids).exists():
        return JsonResponse(
            {'error': 'This student also chose a hostel you do not look after. Ask the hostel office to decide.'}, status=403)

    try:
        application = close_application(application.pk, ApplicationStatus.REJECTED, request.user, reason)
    except ValidationError as exc:
        return JsonResponse({'error': error_text(exc)}, status=400)
    record_action(request, 'APPLICATION_REJECTED', application, student_id=application.student.student_id, reason=reason)
    return JsonResponse({
        'message': f'Application rejected. {application.student.registry.full_name} has been told.',
        'status': application.status,
    })
