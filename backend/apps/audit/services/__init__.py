"""Audit service: records who did what, to which record, from where."""
import ipaddress

from django.conf import settings

from apps.audit.models import AuditLog


def _client_ip(request):
    """Address of the caller. Forwarded addresses count only behind the configured proxy."""
    address = request.META.get('REMOTE_ADDR', '')
    if getattr(settings, 'SECURE_PROXY_SSL_HEADER', None):
        # The nearest proxy appends the last entry; earlier ones can be made up by the caller.
        address = request.META.get('HTTP_X_FORWARDED_FOR', '').split(',')[-1].strip() or address
    try:
        return str(ipaddress.ip_address(address))
    except ValueError:
        return None


def record_action(request, action: str, target, **changes) -> AuditLog:
    """Add one entry to the audit trail for a staff or student action on ``target``."""
    return AuditLog.objects.create(
        actor=request.user if request.user.is_authenticated else None,
        action=action,
        target_model=type(target).__name__,
        target_id=str(target.pk or ''),
        ip_address=_client_ip(request),
        changes_json=changes or None,
    )
