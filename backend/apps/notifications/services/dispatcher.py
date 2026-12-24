"""
Notification Dispatcher and Mailer Service.
Delivers in-app transactional alerts and email notifications across application,
roommate matching, and bed allocation lifecycles.
"""
import logging

from django.conf import settings
from django.core.mail import send_mail

from apps.notifications.models import Notification, NotificationType
from apps.applications.models import HostelApplication
from apps.roommates.models import RoommateRequest
from apps.allocations.models import Allocation
from apps.hostels.models import WardenAssignment

logger = logging.getLogger(__name__)


def send_notification(
    recipient,
    notification_type: str,
    title: str,
    message: str,
    send_email: bool = True,
    email_body: str = ''
) -> Notification:
    """
    Create an in-app database notification and dispatch a notification email.

    ``email_body`` replaces the short in-app message in the email. Call this after the
    transaction it reports on, so a slow mail server never holds database locks.
    """
    notif = Notification.objects.create(
        recipient=recipient,
        notification_type=notification_type,
        title=title,
        message=message,
        is_read=False,
    )

    if send_email and recipient.email:
        from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@hostelportal.lpu.in')
        subject = f"[Hostel Portal] {title}"
        try:
            send_mail(
                subject=subject,
                message=email_body or message,
                from_email=from_email,
                recipient_list=[recipient.email]
            )
        except Exception:
            # The in-app notice is saved, so a mail failure must not undo the action behind it.
            logger.exception('Notification email could not be sent (notification %s)', notif.pk)

    return notif


def notify_application_status_changed(
    application: HostelApplication,
    old_status: str,
    new_status: str,
    remarks: str = ''
) -> Notification:
    """
    Dispatch notification when an application status updates (Approved, Waitlisted, Rejected).
    """
    title = f"Application {application.get_status_display().lower()}"
    summary = f"Your application for {application.cycle.name} is {application.get_status_display().lower()}."
    if remarks:
        summary += f" Note: {remarks}"
    remarks_text = f"\nAdministrative Remarks: {remarks}" if remarks else ""
    email_body = (
        f"Dear {application.student.registry.full_name},\n\n"
        f"Your accommodation application (#{application.id}) for '{application.cycle.name}' "
        f"has been updated from {old_status} to {new_status}.{remarks_text}\n\n"
        f"Please check your portal dashboard for further details.\n"
        f"Hostel Administration"
    )

    return send_notification(
        recipient=application.student.user,
        notification_type=NotificationType.APPLICATION,
        title=title,
        message=summary,
        email_body=email_body,
    )


def notify_roommate_request_received(request: RoommateRequest) -> Notification:
    """
    Dispatch notification to recipient when a new roommate request arrives.
    """
    sender = request.sender
    title = f"Roommate request from {sender.registry.full_name} ({sender.student_id})"
    summary = f"{sender.registry.full_name} would like to share a room with you. Accept or decline it on the Roommates page."
    email_body = (
        f"Dear {request.receiver.registry.full_name},\n\n"
        f"Student {sender.registry.full_name} ({sender.student_id}) has sent you a direct roommate request "
        f"for accommodation cycle '{request.cycle.name}'.\n\n"
        f"Visit the Roommate Request Center in your portal to view their profile, match compatibility, "
        f"and accept or decline the request.\n\n"
        f"Hostel Portal"
    )

    return send_notification(
        recipient=request.receiver.user,
        notification_type=NotificationType.ROOMMATE,
        title=title,
        message=summary,
        email_body=email_body,
    )


def notify_roommate_request_responded(
    request: RoommateRequest,
    action: str
) -> Notification:
    """
    Dispatch notification to requester when their request is accepted or declined.
    """
    receiver = request.receiver
    action_verb = "accepted" if action.upper() == 'ACCEPT' else "declined"
    title = f"Roommate request {action_verb}"
    summary = f"{receiver.registry.full_name} {action_verb} your roommate request."
    email_body = (
        f"Dear {request.sender.registry.full_name},\n\n"
        f"Student {receiver.registry.full_name} ({receiver.student_id}) has {action_verb} your roommate request "
        f"for accommodation cycle '{request.cycle.name}'.\n\n"
        f"Visit the Roommate Center in your portal to view your group status.\n\n"
        f"Hostel Portal"
    )

    return send_notification(
        recipient=request.sender.user,
        notification_type=NotificationType.ROOMMATE,
        title=title,
        message=summary,
        email_body=email_body,
    )


def notify_bed_allocated(allocation: Allocation) -> Notification:
    """
    Dispatch confirmation notification when a bed is allocated to a student.
    """
    bed = allocation.bed
    room = bed.room
    hostel = room.floor.block.hostel
    student = allocation.student

    title = f"Bed allotted: {hostel.code}, room {room.room_number}, bed {bed.bed_identifier}"
    summary = (
        f"{hostel.name}, {room.floor.block.name}, room {room.room_number}, bed {bed.bed_identifier}, "
        f"from {allocation.start_date.strftime('%d %b %Y')} to {allocation.end_date.strftime('%d %b %Y')}."
    )
    email_body = (
        f"Dear {student.registry.full_name},\n\n"
        f"Your hostel accommodation has been successfully allocated for '{allocation.cycle.name}':\n\n"
        f"  Hostel: {hostel.name} ({hostel.code})\n"
        f"  Block: {room.floor.block.name}\n"
        f"  Floor: Floor {room.floor.floor_number}\n"
        f"  Room Number: {room.room_number}\n"
        f"  Bed Identifier: {bed.bed_identifier}\n"
        f"  Occupancy Term: {allocation.start_date.strftime('%B %d, %Y')} to {allocation.end_date.strftime('%B %d, %Y')}\n\n"
        f"Please report to your hostel warden desk upon campus arrival.\n\n"
        f"Hostel Administration"
    )

    return send_notification(
        recipient=student.user,
        notification_type=NotificationType.ALLOCATION,
        title=title,
        message=summary,
        email_body=email_body,
    )


def notify_waitlisted(application: HostelApplication) -> Notification:
    """Tell a student that every chosen hostel is full for now."""
    return send_notification(
        recipient=application.student.user,
        notification_type=NotificationType.APPLICATION,
        title='You are on the waiting list',
        message=(
            f"No bed is free in the hostels you chose for {application.cycle.name}. "
            f"You keep your place, and the hostel office assigns a bed when one is free."
        ),
    )


def notify_group_member_left(group_members, student) -> None:
    """Tell the remaining members of a roommate group that ``student`` is no longer in it."""
    for member in group_members:
        send_notification(
            recipient=member.user,
            notification_type=NotificationType.ROOMMATE,
            title='Your roommate group changed',
            message=f"{student.registry.full_name} is no longer in your roommate group.",
            send_email=False,
        )


GATE_PASS_NOTICES = {
    'warden_approve': ('Gate pass approved', 'Your pass for {place} is approved. Show its code at the gate.'),
    'warden_reject': ('Gate pass rejected', 'Your pass for {place} was not approved. Reason: {remarks}'),
    'security_exit': ('Gate pass: exit recorded', 'You left campus for {place}. You are due back {due}.'),
    'security_return': ('Gate pass: return recorded', 'Your return from {place} is recorded.'),
}


def notify_gate_pass_updated(gate_pass, action: str, due: str) -> Notification | None:
    """In-app notice for the resident when staff act on a gate pass."""
    if action not in GATE_PASS_NOTICES:
        return None
    title, message = GATE_PASS_NOTICES[action]
    return send_notification(
        recipient=gate_pass.student.user,
        notification_type=NotificationType.GATE_PASS,
        title=title,
        message=message.format(place=gate_pass.destination, remarks=gate_pass.warden_remarks, due=due),
        send_email=False,
    )


def notify_ticket_updated(ticket) -> Notification:
    """In-app notice for the resident when a maintenance ticket changes status."""
    message = f"{ticket.title}: {ticket.get_status_display()}."
    if ticket.status == 'RESOLVED' and ticket.resolution_notes:
        message += f" {ticket.resolution_notes}"
    return send_notification(
        recipient=ticket.student.user,
        notification_type=NotificationType.MAINTENANCE,
        title=f"Room repair {ticket.ticket_number}",
        message=message,
        send_email=False,
    )


def notify_hostel_wardens(hostel, notification_type: str, title: str, message: str) -> None:
    """In-app notice for every warden who looks after ``hostel``."""
    wardens = WardenAssignment.objects.filter(hostel=hostel, is_active=True, user__is_active=True)
    Notification.objects.bulk_create([
        Notification(recipient_id=user_id, notification_type=notification_type, title=title[:150], message=message)
        for user_id in wardens.values_list('user_id', flat=True).distinct()
    ])


def mark_notification_as_read(notification_id: int, user) -> bool:
    """Mark a single notification as read."""
    updated = Notification.objects.filter(pk=notification_id, recipient=user).update(is_read=True)
    return updated > 0


def mark_all_notifications_as_read(user) -> int:
    """Mark all unread notifications for a user as read."""
    return Notification.objects.filter(recipient=user, is_read=False).update(is_read=True)
