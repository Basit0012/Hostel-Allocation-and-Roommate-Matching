"""
Living Experience API Views: Outing Gate Passes, RMS Maintenance Tickets, and Residential Economics.
"""
import datetime
import uuid
from decimal import Decimal, InvalidOperation
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods, require_POST
from django.shortcuts import get_object_or_404

from apps.accounts.models import Role
from apps.applications.models import GatePass, PassType, GatePassStatusChoices
from apps.hostels.models import (
    Room,
    RMSTicket,
    RMSTradeCategoryChoices,
    RMSTicketPriorityChoices,
    RMSTicketStatusChoices,
)
from apps.hostels.services.rms import (
    RMSTicketPriority,
    calculate_sla_deadline,
)
from apps.hostels.services.scoping import get_warden_assigned_hostel_ids
from apps.hostels.services.fee_structure import (
    get_fee_tier,
    calculate_electricity_overage,
)
from apps.allocations.models import Allocation
from apps.audit.services import record_action
from apps.notifications.models import NotificationType
from apps.notifications.services.dispatcher import (
    notify_gate_pass_updated,
    notify_hostel_wardens,
    notify_ticket_updated,
)
from .utils import parse_json_object, text_field


def _get_student_or_error(request):
    """Enforces authenticated student access."""
    if not request.user.is_authenticated:
        return None, JsonResponse({'error': 'Authentication required.'}, status=401)
    if request.user.role != Role.STUDENT or not hasattr(request.user, 'student_profile'):
        return None, JsonResponse({'error': 'Student profile required.'}, status=403)
    return request.user.student_profile, None


def _is_staff_user(user):
    """Wardens and administrators."""
    return user.is_authenticated and (user.is_superuser or user.role in (Role.WARDEN, Role.ADMIN))


def _sees_every_hostel(user):
    return user.is_superuser or user.role == Role.ADMIN


def _gate_passes_visible_to(user):
    """Gate passes a staff member may handle: residents of their assigned hostels only."""
    passes = GatePass.objects.select_related('student', 'student__registry')
    if _sees_every_hostel(user):
        return passes
    return passes.filter(
        student__in=Allocation.objects.filter(
            is_active=True,
            bed__room__floor__block__hostel_id__in=get_warden_assigned_hostel_ids(user),
        ).values('student_id')
    )


def _rms_tickets_visible_to(user):
    """Maintenance tickets a staff member may handle: rooms in their assigned hostels only."""
    tickets = RMSTicket.objects.select_related('room', 'room__floor__block__hostel', 'student')
    if _sees_every_hostel(user):
        return tickets
    return tickets.filter(room__floor__block__hostel_id__in=get_warden_assigned_hostel_ids(user))


def _parse_aware_datetime(value):
    """Parse an ISO 8601 string; a value without an offset is read as campus time."""
    try:
        parsed = parse_datetime(value) if isinstance(value, str) else None
    except ValueError:
        return None
    if parsed and timezone.is_naive(parsed):
        parsed = timezone.make_aware(parsed)
    return parsed


def _campus_time(value):
    return timezone.localtime(value).strftime('%d %b, %I:%M %p')


# =============================================================================
# 1. OUTING & GATE PASS ENDPOINTS
# =============================================================================

# The turnstile code is only issued while the pass can actually be used.
USABLE_PASS_STATUSES = (
    GatePassStatusChoices.APPROVED,
    GatePassStatusChoices.ACTIVE_OUTSIDE,
    GatePassStatusChoices.OVERDUE,
)

# Names sent by earlier versions of the web app.
PASS_TYPE_ALIASES = {
    'NIGHT_OUT': PassType.OUTSTATION_PASS,
    'LEAVE': PassType.OUTSTATION_PASS,
    'EMERGENCY': PassType.EMERGENCY_LEAVE,
}


@require_http_methods(["GET", "POST"])
def gate_pass_api_view(request):
    """
    GET: List gate passes (student's own passes, or all building passes for wardens).
    POST: Submit a new gate pass request.
    """
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required.'}, status=401)

    student, error_resp = _get_student_or_error(request)
    if error_resp and getattr(request.user, 'role', None) not in (Role.WARDEN, Role.ADMIN):
        return error_resp

    if request.method == 'GET':
        if student:
            passes = GatePass.objects.filter(student=student).order_by('-created_at')
        else:
            # Every pass that still needs something from staff, then the latest finished ones.
            visible = _gate_passes_visible_to(request.user).order_by('-created_at')
            finished = (GatePassStatusChoices.REJECTED, GatePassStatusChoices.CLOSED_RETURNED)
            passes = [*visible.exclude(status__in=finished), *visible.filter(status__in=finished)[:30]]

        data = []
        for p in passes:
            data.append({
                'id': p.id,
                'student_name': getattr(p.student, 'full_name', 'Student'),
                'student_id': getattr(p.student, 'student_id', 'N/A'),
                'pass_type': p.pass_type,
                'pass_type_display': p.get_pass_type_display(),
                'destination': p.destination,
                'reason': p.reason,
                'departure_date': p.departure_date.isoformat() if p.departure_date else None,
                'expected_return_date': p.expected_return_date.isoformat() if p.expected_return_date else None,
                'actual_exit_time': p.actual_exit_time.isoformat() if p.actual_exit_time else None,
                'actual_return_time': p.actual_return_time.isoformat() if p.actual_return_time else None,
                'status': p.status,
                'status_display': p.get_status_display(),
                'qr_token': str(p.qr_token) if p.status in USABLE_PASS_STATUSES else None,
                'parent_consent_at': p.parent_consent_at.isoformat() if p.parent_consent_at else None,
                'warden_approved_at': p.warden_approved_at.isoformat() if p.warden_approved_at else None,
                'warden_remarks': p.warden_remarks,
                'created_at': p.created_at.isoformat(),
            })
        return JsonResponse({'gate_passes': data})

    # POST: Apply for Gate Pass
    if not student:
        return error_resp
    allocation = Allocation.objects.filter(student=student, is_active=True).select_related(
        'bed__room__floor__block__hostel').first()
    if not allocation:
        return JsonResponse({'error': 'Gate passes are available once you have been allotted a bed.'}, status=400)

    body = parse_json_object(request)
    destination = text_field(body, 'destination')
    reason = text_field(body, 'reason')
    departure_str = body.get('departure_date')
    return_str = body.get('expected_return_date')

    if not destination or not reason or not departure_str or not return_str:
        return JsonResponse({'error': 'Destination, reason, departure, and expected return are required.'}, status=400)
    if len(destination) > 200:
        return JsonResponse({'error': 'Destination must be 200 characters or fewer.'}, status=400)

    pass_type = text_field(body, 'pass_type') or PassType.DAY_PASS
    pass_type = PASS_TYPE_ALIASES.get(pass_type, pass_type)
    if pass_type not in PassType.values:
        return JsonResponse({'error': 'Choose a valid pass type.'}, status=400)

    departure_dt = _parse_aware_datetime(departure_str)
    return_dt = _parse_aware_datetime(return_str)

    if not departure_dt or not return_dt:
        return JsonResponse({'error': 'Enter valid departure and return dates.'}, status=400)

    # A few minutes of tolerance for the time spent filling in the form.
    if departure_dt < timezone.now() - datetime.timedelta(minutes=15):
        return JsonResponse({'error': 'Departure time cannot be in the past.'}, status=400)

    if return_dt <= departure_dt:
        return JsonResponse({'error': 'Expected return must be after departure time.'}, status=400)

    if pass_type == PassType.DAY_PASS and timezone.localdate(return_dt) != timezone.localdate(departure_dt):
        return JsonResponse(
            {'error': 'A day pass ends on the day it starts. Choose outstation or home leave to stay overnight.'}, status=400)

    gate_pass = GatePass.objects.create(
        student=student,
        pass_type=pass_type,
        destination=destination,
        reason=reason,
        departure_date=departure_dt,
        expected_return_date=return_dt,
        status=GatePassStatusChoices.SUBMITTED,
    )
    notify_hostel_wardens(
        allocation.bed.room.floor.block.hostel, NotificationType.GATE_PASS,
        f'Gate pass request from {student.registry.full_name}',
        f'{destination}, leaving {_campus_time(departure_dt)}.',
    )

    return JsonResponse({
        'message': 'Gate Pass submitted successfully.',
        'gate_pass': {
            'id': gate_pass.id,
            'pass_type': gate_pass.pass_type,
            'pass_type_display': gate_pass.get_pass_type_display(),
            'destination': gate_pass.destination,
            'status': gate_pass.status,
            'status_display': gate_pass.get_status_display(),
            'qr_token': None,
            'created_at': gate_pass.created_at.isoformat(),
        }
    }, status=201)


# action -> (statuses it may start from, resulting status, confirmation message)
_AWAITING_DECISION = (
    GatePassStatusChoices.SUBMITTED,
    GatePassStatusChoices.PENDING_PARENT,
    GatePassStatusChoices.PENDING_WARDEN,
)
GATE_PASS_ACTIONS = {
    'parent_consent': (
        (GatePassStatusChoices.SUBMITTED, GatePassStatusChoices.PENDING_PARENT),
        GatePassStatusChoices.PENDING_WARDEN, 'Parent consent verified.',
    ),
    # A warden may decide straight from SUBMITTED: the web app has no separate consent step.
    'warden_approve': (_AWAITING_DECISION, GatePassStatusChoices.APPROVED, 'Gate Pass approved.'),
    'warden_reject': (_AWAITING_DECISION, GatePassStatusChoices.REJECTED, 'Gate Pass rejected.'),
    'security_exit': (
        (GatePassStatusChoices.APPROVED,), GatePassStatusChoices.ACTIVE_OUTSIDE, 'Turnstile exit verified.',
    ),
    'security_return': (
        (GatePassStatusChoices.ACTIVE_OUTSIDE, GatePassStatusChoices.OVERDUE),
        GatePassStatusChoices.CLOSED_RETURNED, 'Turnstile entry return verified.',
    ),
    'cancel': (_AWAITING_DECISION, GatePassStatusChoices.REJECTED, 'Gate pass cancelled.'),
}


@require_POST
def gate_pass_action_view(request, pk):
    """
    Transition Gate Pass state.

    Students may only cancel their own pass. Every other action needs a warden of the
    resident's hostel or an administrator:
    - parent_consent -> PENDING_WARDEN
    - warden_approve -> APPROVED
    - warden_reject -> REJECTED
    - security_exit -> ACTIVE_OUTSIDE
    - security_return -> CLOSED_RETURNED
    - cancel -> REJECTED
    """
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required.'}, status=401)

    body = parse_json_object(request)
    action = text_field(body, 'action').lower()

    is_staff = _is_staff_user(request.user)
    if is_staff:
        visible = _gate_passes_visible_to(request.user)
    else:
        student, error_resp = _get_student_or_error(request)
        if error_resp:
            return error_resp
        if action != 'cancel':
            return JsonResponse({'error': 'Only hostel staff can do this.'}, status=403)
        visible = GatePass.objects.filter(student=student)

    if action not in GATE_PASS_ACTIONS:
        return JsonResponse({'error': f'Unrecognized action: {action}'}, status=400)

    allowed_from, target, message = GATE_PASS_ACTIONS[action]
    now = timezone.now()

    with transaction.atomic():
        # Lock the row by id alone: the visibility query joins nullable tables.
        pass_id = get_object_or_404(visible, pk=pk).pk
        gate_pass = GatePass.objects.select_for_update().get(pk=pass_id)

        if gate_pass.status not in allowed_from:
            return JsonResponse(
                {'error': f'This pass is already marked "{gate_pass.get_status_display()}", so that action is not available.'},
                status=400,
            )

        if action == 'security_exit':
            if timezone.localdate(now) < timezone.localdate(gate_pass.departure_date):
                starts = timezone.localtime(gate_pass.departure_date).strftime('%d %b %Y')
                return JsonResponse({'error': f'This pass starts on {starts}.'}, status=400)
            if now > gate_pass.expected_return_date:
                return JsonResponse({'error': 'This pass has expired. The resident needs a new one.'}, status=400)

        gate_pass.status = target
        if action == 'parent_consent':
            gate_pass.parent_consent_at = now
        elif action == 'warden_approve':
            gate_pass.warden = request.user
            gate_pass.warden_approved_at = now
            gate_pass.warden_remarks = text_field(body, 'remarks') or 'Approved by warden.'
        elif action == 'warden_reject':
            gate_pass.warden = request.user
            gate_pass.warden_remarks = text_field(body, 'remarks') or 'Rejected by warden.'
        elif action == 'security_exit':
            gate_pass.actual_exit_time = now
        elif action == 'security_return':
            gate_pass.actual_return_time = now
        elif action == 'cancel':
            gate_pass.warden_remarks = 'Cancelled by hostel staff.' if is_staff else 'Cancelled by student.'
        gate_pass.save()

    record_action(
        request, f'GATE_PASS_{action.upper()}', gate_pass,
        student_id=gate_pass.student.student_id, status=gate_pass.status,
    )
    notify_gate_pass_updated(gate_pass, action, due=_campus_time(gate_pass.expected_return_date))

    payload = {'message': message, 'status': gate_pass.status}
    if action == 'warden_approve':
        payload['qr_token'] = str(gate_pass.qr_token)
    return JsonResponse(payload)


# =============================================================================
# 2. RELATIONSHIP MANAGEMENT SYSTEM (RMS) MAINTENANCE TICKETS
# =============================================================================

@require_http_methods(["GET", "POST"])
def rms_tickets_api_view(request):
    """
    GET: List room complaints for student or assigned building.
    POST: Submit new maintenance request with automated SLA calculation.
    """
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required.'}, status=401)
    student, error_resp = _get_student_or_error(request)
    if error_resp and getattr(request.user, 'role', None) not in (Role.WARDEN, Role.ADMIN):
        return error_resp

    if request.method == 'GET':
        if student:
            tickets = RMSTicket.objects.filter(student=student).select_related('room', 'room__floor__block__hostel').order_by('-created_at')
        else:
            tickets = _rms_tickets_visible_to(request.user).order_by('-created_at')[:50]

        now = timezone.now()
        data = []
        for t in tickets:
            is_escalated = (
                t.status not in (RMSTicketStatusChoices.RESOLVED, RMSTicketStatusChoices.CLOSED)
                and now > t.sla_deadline
            )
            data.append({
                'id': t.id,
                'ticket_number': t.ticket_number,
                'room_number': t.room.room_number,
                'hostel_name': t.room.floor.block.hostel.name,
                'hostel_code': t.room.floor.block.hostel.code,
                'category': t.category,
                'category_display': t.get_category_display(),
                'priority': t.priority,
                'priority_display': t.get_priority_display(),
                'status': t.status,
                'status_display': t.get_status_display(),
                'title': t.title,
                'description': t.description,
                'sla_deadline': t.sla_deadline.isoformat(),
                'is_escalated': is_escalated or t.status == RMSTicketStatusChoices.ESCALATED,
                'resolved_at': t.resolved_at.isoformat() if t.resolved_at else None,
                'resolution_notes': t.resolution_notes,
                'created_at': t.created_at.isoformat(),
            })
        return JsonResponse({'tickets': data})

    # POST: Report Room Issue
    if not student:
        return error_resp

    body = parse_json_object(request)
    category = text_field(body, 'category') or RMSTradeCategoryChoices.ELECTRICAL
    priority = text_field(body, 'priority') or RMSTicketPriorityChoices.MEDIUM
    title = text_field(body, 'title')
    description = text_field(body, 'description')

    if not title or not description:
        return JsonResponse({'error': 'Title and description are required.'}, status=400)
    if len(title) > 200:
        return JsonResponse({'error': 'Title must be 200 characters or fewer.'}, status=400)
    if category not in RMSTradeCategoryChoices.values:
        return JsonResponse({'error': 'Choose a valid maintenance category.'}, status=400)
    if priority not in RMSTicketPriorityChoices.values:
        return JsonResponse({'error': 'Choose a valid priority.'}, status=400)

    # A ticket always belongs to the reporting student's own room.
    alloc = Allocation.objects.filter(student=student, is_active=True).select_related(
        'bed__room__floor__block__hostel').first()
    if not alloc:
        return JsonResponse({'error': 'You can report a room issue once you have been allotted a bed.'}, status=400)
    room = alloc.bed.room

    sla_deadline = calculate_sla_deadline(RMSTicketPriority(priority))

    with transaction.atomic():
        ticket = RMSTicket.objects.create(
            ticket_number=f'TMP-{uuid.uuid4().hex[:24]}',
            student=student,
            room=room,
            category=category,
            priority=priority,
            status=RMSTicketStatusChoices.OPEN,
            title=title,
            description=description,
            sla_deadline=sla_deadline,
        )
        # Numbered from the row id, which stays unique after deletions and under load.
        ticket.ticket_number = f'RMS-{timezone.now().year}-{ticket.pk:05d}'
        ticket.save(update_fields=['ticket_number'])
    notify_hostel_wardens(
        room.floor.block.hostel, NotificationType.MAINTENANCE,
        f'Repair reported in room {room.room_number}',
        f'{title}. {ticket.get_category_display()}, {ticket.get_priority_display()}, {ticket.ticket_number}.',
    )

    return JsonResponse({
        'message': 'Maintenance ticket logged successfully.',
        'ticket': {
            'id': ticket.id,
            'ticket_number': ticket.ticket_number,
            'title': ticket.title,
            'category_display': ticket.get_category_display(),
            'priority_display': ticket.get_priority_display(),
            'sla_deadline': ticket.sla_deadline.isoformat(),
            'status': ticket.status,
            'created_at': ticket.created_at.isoformat(),
        }
    }, status=201)


@require_POST
def rms_ticket_update_view(request, pk):
    """Update maintenance ticket status. Wardens of the room's hostel and administrators only."""
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required.'}, status=401)
    if not _is_staff_user(request.user):
        return JsonResponse({'error': 'Only hostel staff can update maintenance tickets.'}, status=403)

    ticket = get_object_or_404(_rms_tickets_visible_to(request.user), pk=pk)
    body = parse_json_object(request)

    new_status = body.get('status')
    notes = text_field(body, 'notes')

    if new_status in RMSTicketStatusChoices.values:
        old_status = ticket.status
        ticket.status = new_status
        if new_status == RMSTicketStatusChoices.RESOLVED:
            ticket.resolved_at = timezone.now()
            ticket.resolution_notes = notes or 'Resolved by maintenance team.'
        elif new_status == RMSTicketStatusChoices.ESCALATED:
            ticket.escalated_at = timezone.now()
        ticket.save()
        if new_status != old_status:
            record_action(
                request, 'TICKET_UPDATED', ticket, ticket=ticket.ticket_number, old=old_status, new=new_status)
            notify_ticket_updated(ticket)
        return JsonResponse({'message': 'Ticket updated.', 'status': ticket.status})

    return JsonResponse({'error': 'Invalid status provided.'}, status=400)


# =============================================================================
# 3. RESIDENTIAL ECONOMICS & OVERAGE CALCULATOR
# =============================================================================

# Pro Bricks 6 Regional Indian Dining Options
MESS_CUISINE_OPTIONS = [
    {
        'id': 'NORTH_INDIAN',
        'name': 'North Indian Royal Feast',
        'description': 'Rotis, paneer, dals, curd, rice, seasonal vegetable subzi, and dessert.',
        'monthly_fee': 4500,
        'tags': ['Vegetarian', 'High Protein', 'Popular'],
    },
    {
        'id': 'SOUTH_INDIAN',
        'name': 'South Indian Traditional',
        'description': 'Idli, dosa, medu vada, sambar, rasam, curd rice, coconut chutneys, and poriyal.',
        'monthly_fee': 4400,
        'tags': ['Vegetarian', 'Nutritious', 'Fermented'],
    },
    {
        'id': 'RAJASTHANI',
        'name': 'Rajasthani Marwari Thali',
        'description': 'Dal baati churma, gatte ki subzi, ker sangri, bajra roti, and chaas.',
        'monthly_fee': 4600,
        'tags': ['Rich', 'Desi Ghee', 'Specialty'],
    },
    {
        'id': 'GUJARATI',
        'name': 'Kathiyawadi & Gujarati Sattvik',
        'description': 'Sweet & savory dals, thepla, khichdi kadhi, farsan, and shrikhand.',
        'monthly_fee': 4400,
        'tags': ['Mild Spice', 'Wholesome', 'Sattvik'],
    },
    {
        'id': 'HARYANVI',
        'name': 'Haryanvi Desi Diet',
        'description': 'Fresh malai curd, kadhi pakora, missed roti, paneer bhurji, and lassi.',
        'monthly_fee': 4600,
        'tags': ['Dairy Rich', 'High Calorie', 'Hearty'],
    },
    {
        'id': 'EASTERN',
        'name': 'Eastern & Bengali Coastal',
        'description': 'Shukto, chholar dal, luchi, fish curry / paneer curry, and mishti doi.',
        'monthly_fee': 4800,
        'tags': ['Non-Veg Option', 'Aromatic', 'Delicacy'],
    },
]

MEAL_PLAN_MULTIPLIERS = {
    'FOUR_MEAL': {'label': '4 Meals (Breakfast + Lunch + Evening Snacks + Dinner)', 'ratio': Decimal('1.00')},
    'THREE_MEAL': {'label': '3 Meals (Breakfast + Lunch + Dinner)', 'ratio': Decimal('0.85')},
    'TWO_MEAL': {'label': '2 Meals (Brunch + Dinner)', 'ratio': Decimal('0.65')},
}


@require_http_methods(["GET", "POST"])
def economics_calculator_api_view(request):
    """
    Computes exact 10-month session fee, EDB savings of ₹10,000,
    mess meal plan additions, and electricity allowance vs potential overage.
    """
    params = parse_json_object(request) if request.method == 'POST' else request.GET

    category = str(params.get('category') or 'STANDARD').upper()
    cooling_type = str(params.get('cooling_type') or 'AIR_CONDITIONED').upper()
    is_edb = str(params.get('is_edb_eligible', 'true')).lower() in ('true', '1', 'yes')
    cuisine_id = params.get('mess_cuisine', 'NORTH_INDIAN')
    meal_plan_id = params.get('meal_plan', 'FOUR_MEAL')
    if not isinstance(meal_plan_id, str) or meal_plan_id not in MEAL_PLAN_MULTIPLIERS:
        meal_plan_id = 'FOUR_MEAL'
    try:
        seater_count = int(params.get('seater_count') or 2)
        estimated_kwh = Decimal(str(params.get('estimated_kwh') or '0'))
    except (TypeError, ValueError, InvalidOperation):
        return JsonResponse({'error': 'Room capacity and electricity units must be numbers.'}, status=400)
    if not estimated_kwh.is_finite() or estimated_kwh > 100000:
        return JsonResponse({'error': 'Enter a realistic number of electricity units.'}, status=400)

    tier = get_fee_tier(category, seater_count, cooling_type)
    if not tier:
        return JsonResponse({'error': 'No published fee exists for that room type.'}, status=400)

    std_fee = tier.standard_fee
    edb_fee = tier.edb_fee
    edb_savings = std_fee - edb_fee # Exactly ₹10,000
    hostel_fee = edb_fee if is_edb else std_fee

    # Mess calculation (10 months)
    selected_cuisine = next((c for c in MESS_CUISINE_OPTIONS if c['id'] == cuisine_id), MESS_CUISINE_OPTIONS[0])
    plan_info = MEAL_PLAN_MULTIPLIERS.get(meal_plan_id, MEAL_PLAN_MULTIPLIERS['FOUR_MEAL'])
    monthly_mess = (Decimal(str(selected_cuisine['monthly_fee'])) * plan_info['ratio']).quantize(Decimal('1.00'))
    session_mess_fee = monthly_mess * Decimal('10')

    # Electricity overage
    if estimated_kwh <= Decimal('0'):
        estimated_kwh = tier.quota_kwh

    electricity_calc = calculate_electricity_overage(
        consumed_units=estimated_kwh,
        allocated_quota=tier.quota_kwh,
        resident_count=seater_count,
        commercial_rate=Decimal('8.50')
    )

    total_annual_cost = hostel_fee + session_mess_fee + electricity_calc['per_resident_share']

    return JsonResponse({
        'specification': {
            'category': category,
            'seater_count': seater_count,
            'cooling_type': cooling_type,
            'is_edb_eligible': is_edb,
        },
        'pricing': {
            'standard_fee': float(std_fee),
            'edb_fee': float(edb_fee),
            'edb_savings': float(edb_savings),
            'applicable_hostel_fee': float(hostel_fee),
        },
        'electricity': {
            'quota_kwh': float(tier.quota_kwh),
            'consumed_kwh': float(electricity_calc['consumed_units']),
            'overage_kwh': float(electricity_calc['overage_units']),
            'rate_per_unit': float(electricity_calc['rate_per_unit']),
            'total_room_overage_charge': float(electricity_calc['total_overage_charge']),
            'per_resident_share': float(electricity_calc['per_resident_share']),
        },
        'mess': {
            'cuisine_id': selected_cuisine['id'],
            'cuisine_name': selected_cuisine['name'],
            'meal_plan': meal_plan_id,
            'meal_plan_label': plan_info['label'],
            'monthly_fee': float(monthly_mess),
            'session_10_month_fee': float(session_mess_fee),
            'available_cuisines': MESS_CUISINE_OPTIONS,
        },
        'summary': {
            'total_annual_cost': float(total_annual_cost),
        }
    })
