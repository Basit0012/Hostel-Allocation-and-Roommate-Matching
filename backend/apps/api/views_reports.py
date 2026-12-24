"""
API Reports Views: occupancy and intake figures for hostel staff, and the audit trail for administrators.
Wardens see their assigned hostels only.
"""
from django.db.models import Count, Q
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.http import require_GET

from apps.accounts.models import Role
from apps.applications.models import (
    AccommodationCycle, ApplicationStatus, GatePass, GatePassStatusChoices, HostelApplication,
)
from apps.allocations.models import Allocation
from apps.audit.models import AuditLog
from apps.audit.services import record_action
from apps.hostels.models import Hostel, RMSTicket, RMSTicketStatusChoices
from apps.hostels.services.occupancy import get_hostel_occupancy_summary
from apps.hostels.services.reports import generate_occupancy_csv, get_warden_scoped_hostels

AUDIT_LIMIT = 50


def _refuse(request, roles):
    user = request.user
    if not user.is_authenticated:
        return JsonResponse({'error': 'Authentication required.'}, status=401)
    if not (user.is_superuser or user.role in roles):
        return JsonResponse({'error': 'Your account does not have access to this.'}, status=403)
    return None


@require_GET
def report_summary_view(request):
    """Occupancy per hostel, the intake by status, and the maintenance and gate workload."""
    if error := _refuse(request, (Role.WARDEN, Role.ADMIN)):
        return error

    hostel_ids = set(get_warden_scoped_hostels(request.user).values_list('id', flat=True))
    hostels = [row for row in get_hostel_occupancy_summary() if row['hostel_id'] in hostel_ids]
    total = sum(row['total_beds'] for row in hostels)
    occupied = sum(row['occupied_beds'] for row in hostels)

    cycle = AccommodationCycle.objects.filter(is_active=True).first()
    # An application may name a hostel in several choices, so pick by id instead of joining.
    applications = HostelApplication.objects.filter(
        cycle=cycle,
        pk__in=HostelApplication.objects.filter(choices__hostel_id__in=hostel_ids).values('pk'),
    )
    by_status = dict(applications.order_by().values_list('status').annotate(Count('id')))

    residents = Allocation.objects.filter(is_active=True, bed__room__floor__block__hostel_id__in=hostel_ids)
    branches = residents.order_by().values('student__registry__branch__name').annotate(count=Count('id')).order_by('-count')

    now = timezone.now()
    finished = (RMSTicketStatusChoices.RESOLVED, RMSTicketStatusChoices.CLOSED)
    tickets = RMSTicket.objects.filter(room__floor__block__hostel_id__in=hostel_ids).aggregate(
        open=Count('id', filter=~Q(status__in=finished)),
        late=Count('id', filter=~Q(status__in=finished) & Q(sla_deadline__lt=now)),
        resolved=Count('id', filter=Q(status__in=finished)),
    )
    outside = Q(status__in=(GatePassStatusChoices.ACTIVE_OUTSIDE, GatePassStatusChoices.OVERDUE))
    passes = GatePass.objects.filter(student__in=residents.values('student_id')).aggregate(
        outside=Count('id', filter=outside),
        late=Count('id', filter=outside & Q(expected_return_date__lt=now)),
    )

    return JsonResponse({
        'generated_at': now.isoformat(),
        'cycle_name': cycle.name if cycle else None,
        'occupancy': {
            'total_beds': total,
            'occupied_beds': occupied,
            'vacant_beds': sum(row['vacant_beds'] for row in hostels),
            'other_beds': sum(row['reserved_beds'] + row['maintenance_beds'] for row in hostels),
            'occupancy_rate': round(occupied / total * 100, 1) if total else 0,
        },
        'hostels': hostels,
        'applications': [
            {'status': value, 'label': str(label), 'count': by_status.get(value, 0)}
            for value, label in ApplicationStatus.choices if value != ApplicationStatus.DRAFT
        ],
        'branches': [{'name': b['student__registry__branch__name'], 'count': b['count']} for b in branches],
        'maintenance': tickets,
        'gate': passes,
    })


@require_GET
def occupancy_csv_view(request):
    """Bed-by-bed occupancy as a spreadsheet file. It holds resident names, so each download is audited."""
    if error := _refuse(request, (Role.WARDEN, Role.ADMIN)):
        return error

    hostel_id = request.GET.get('hostel_id', '')
    hostel = None
    if hostel_id:
        hostel = get_warden_scoped_hostels(request.user).filter(pk=hostel_id).first() if hostel_id.isdecimal() else None
        if not hostel:
            return JsonResponse({'error': 'This hostel could not be found.'}, status=404)
    response = generate_occupancy_csv(request.user, hostel_id=hostel.pk if hostel else None)
    record_action(request, 'OCCUPANCY_EXPORTED', hostel or Hostel(), scope=hostel.code if hostel else 'ALL')
    return response


@require_GET
def audit_log_view(request):
    """The latest recorded actions. Administrators only."""
    if error := _refuse(request, (Role.ADMIN,)):
        return error
    entries = AuditLog.objects.select_related('actor')[:AUDIT_LIMIT]
    return JsonResponse({
        'total': AuditLog.objects.count(),
        'entries': [
            {
                'id': e.id,
                'actor': e.actor.email if e.actor else None,
                'action': e.action,
                'target': f'{e.target_model} {e.target_id}',
                'details': e.changes_json or {},
                'timestamp': e.timestamp.isoformat(),
            } for e in entries
        ],
    })
