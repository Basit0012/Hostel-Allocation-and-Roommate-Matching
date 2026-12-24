"""
Applications Submission Service: Handles atomic multi-priority application creation and status transitions.
"""
from typing import List, Dict, Any
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.students.models import StudentProfile
from apps.hostels.models import BedStatus, Hostel, Room, RoomStatus
from apps.notifications.models import Notification, NotificationType
from apps.notifications.services.dispatcher import notify_application_status_changed, notify_group_member_left
from apps.roommates.services.requests import release_from_roommates
from apps.applications.models import (
    AccommodationCycle,
    HostelApplication,
    ApplicationChoice,
    ApplicationStatus,
    ApplicationStatusHistory,
)
from .eligibility import check_student_eligibility, is_hostel_eligible_for_student


def submit_hostel_application(
    student: StudentProfile,
    cycle: AccommodationCycle,
    choices_data: List[Dict[str, Any]]
) -> HostelApplication:
    """
    Submits a new hostel application with up to 3 prioritized choices in an atomic transaction.

    Args:
        student: StudentProfile submitting application
        cycle: Active AccommodationCycle
        choices_data: List of dicts with keys: 'priority' (1-3), 'hostel' (Hostel instance), 'room' (optional Room instance)

    Raises:
        ValidationError: If student is ineligible, has existing application, or invalid choices.
    """
    # 1. Eligibility validation
    eligible, reason = check_student_eligibility(student, cycle)
    if not eligible:
        raise ValidationError(reason)

    # 2. Choices count validation (Rule 1: Up to 3 prioritized choices)
    if not choices_data or len(choices_data) > 3:
        raise ValidationError(_('You must specify between 1 and 3 prioritized hostel choices.'))

    # 3. Validate unique priority ranks
    priorities = [c.get('priority') for c in choices_data]
    if len(priorities) != len(set(priorities)):
        raise ValidationError(_('Each choice must have a unique priority rank (1, 2, or 3).'))
    if any(p not in (1, 2, 3) for p in priorities):
        raise ValidationError(_('Choice priority must be 1, 2, or 3.'))

    # The same hostel may be listed twice only when each choice names a different room
    targets = [(c['hostel'].pk, c['room'].pk if c.get('room') else None)
               for c in choices_data if isinstance(c.get('hostel'), Hostel)]
    if len(targets) != len(set(targets)):
        raise ValidationError(_('Each choice must be a different hostel or room.'))

    # 4. Validate each choice
    validated_choices = []
    for item in choices_data:
        priority = item.get('priority')
        hostel = item.get('hostel')
        room = item.get('room')

        if not hostel or not isinstance(hostel, Hostel):
            raise ValidationError(_(f'A valid hostel is required for choice #{priority}.'))

        if hostel.status != 'ACTIVE':
            raise ValidationError(_(f'Hostel {hostel.name} is not currently accepting applications.'))

        # Enforce gender policy
        if not is_hostel_eligible_for_student(student, hostel):
            raise ValidationError(
                _(f'Hostel {hostel.name} ({hostel.get_gender_policy_display()}) is not eligible for your profile.')
            )

        if room:
            if not isinstance(room, Room):
                raise ValidationError(_('Invalid room selection.'))
            if room.floor.block.hostel_id != hostel.id:
                raise ValidationError(_(f'Room {room.room_number} does not belong to hostel {hostel.name}.'))
            bed_statuses = list(room.beds.values_list('status', flat=True))
            if room.status != RoomStatus.AVAILABLE or (bed_statuses and BedStatus.VACANT not in bed_statuses):
                raise ValidationError(_(f'Room {room.room_number} in {hostel.name} has no vacant beds. Choose another room.'))

        validated_choices.append({
            'priority': priority,
            'hostel': hostel,
            'room': room,
        })

    # 5. Atomic transaction execution
    with transaction.atomic():
        # One row per student per cycle (Rule 6): a rejected or cancelled application is
        # reopened with the new choices, and its history is kept.
        application = HostelApplication.objects.select_for_update().filter(student=student, cycle=cycle).first()
        previous_status = 'DRAFT'
        if application:
            if application.status not in (ApplicationStatus.CANCELLED, ApplicationStatus.REJECTED):
                raise ValidationError(_(f'You already have an active application for {cycle.name}.'))
            previous_status = application.status
            application.status = ApplicationStatus.SUBMITTED
            application.submitted_at = timezone.now()
            application.reviewed_by = None
            application.reviewed_at = None
            application.review_notes = ''
            application.save()
            application.choices.all().delete()
        else:
            application = HostelApplication.objects.create(
                student=student,
                cycle=cycle,
                status=ApplicationStatus.SUBMITTED
            )

        for choice in validated_choices:
            ApplicationChoice.objects.create(
                application=application,
                hostel=choice['hostel'],
                room=choice['room'],
                priority=choice['priority']
            )

        ApplicationStatusHistory.objects.create(
            application=application,
            from_status=previous_status,
            to_status=ApplicationStatus.SUBMITTED,
            notes='Initial student application submitted.' if previous_status == 'DRAFT' else 'Student reapplied with new choices.'
        )

        Notification.objects.create(
            recipient=student.user,
            title='Application received',
            message=f'Your choices for {cycle.name} are with the warden for review.',
            notification_type=NotificationType.APPLICATION
        )

    return application


def update_application_status(
    application: HostelApplication,
    new_status: str,
    changed_by,
    notes: str = ''
) -> HostelApplication:
    """
    Transitions application status, records immutable history, and alerts the applicant.
    """
    if new_status not in ApplicationStatus.values:
        raise ValidationError(_(f'Invalid application status: {new_status}'))

    old_status = application.status

    with transaction.atomic():
        application.status = new_status
        application.reviewed_by = changed_by
        application.reviewed_at = timezone.now()
        application.review_notes = notes
        application.save(update_fields=['status', 'reviewed_by', 'reviewed_at', 'review_notes'])

        ApplicationStatusHistory.objects.create(
            application=application,
            from_status=old_status,
            to_status=new_status,
            changed_by=changed_by,
            notes=notes
        )

    notify_application_status_changed(
        application,
        old_status=ApplicationStatus(old_status).label,
        new_status=application.get_status_display(),
        remarks=notes,
    )
    return application


# Applications that are on file and have not led to a bed yet.
OPEN_STATUSES = (
    ApplicationStatus.SUBMITTED,
    ApplicationStatus.UNDER_REVIEW,
    ApplicationStatus.APPROVED,
    ApplicationStatus.WAITLISTED,
)


def close_application(application_id: int, new_status: str, changed_by, notes: str) -> HostelApplication:
    """
    Reject or withdraw an open application. The student also leaves any roommate group for
    the cycle, since a group with a closed application can never be allotted together.
    """
    with transaction.atomic():
        application = HostelApplication.objects.select_for_update().get(pk=application_id)
        if application.status not in OPEN_STATUSES:
            raise ValidationError(
                _(f'This application is already {application.get_status_display().lower()}, so it cannot be changed.')
            )
        old_status = application.status
        application.status = new_status
        application.review_notes = notes
        if new_status == ApplicationStatus.REJECTED:
            application.reviewed_by = changed_by
            application.reviewed_at = timezone.now()
        application.save(update_fields=['status', 'review_notes', 'reviewed_by', 'reviewed_at'])
        ApplicationStatusHistory.objects.create(
            application=application, from_status=old_status, to_status=new_status, changed_by=changed_by, notes=notes,
        )
        remaining = release_from_roommates(application.student, application.cycle)

    if new_status == ApplicationStatus.REJECTED:
        notify_application_status_changed(
            application,
            old_status=ApplicationStatus(old_status).label,
            new_status=application.get_status_display(),
            remarks=notes,
        )
    notify_group_member_left(remaining, application.student)
    return application
