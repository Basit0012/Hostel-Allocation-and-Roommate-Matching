"""
API Notifications Views: each signed-in person's own notices, newest first.
"""
from django.http import JsonResponse
from django.views.decorators.http import require_GET, require_POST

from apps.notifications.models import Notification
from apps.notifications.services.dispatcher import mark_all_notifications_as_read

LIST_LIMIT = 30


def _signed_out():
    return JsonResponse({'error': 'Authentication required.'}, status=401)


def _unread_count(user):
    return Notification.objects.filter(recipient=user, is_read=False).count()


@require_GET
def notification_list_view(request):
    """The latest notices and how many are unread in total."""
    if not request.user.is_authenticated:
        return _signed_out()
    notices = Notification.objects.filter(recipient=request.user).order_by('-created_at', '-id')[:LIST_LIMIT]
    return JsonResponse({
        'unread_count': _unread_count(request.user),
        'notifications': [
            {
                'id': n.id,
                'type': n.notification_type,
                'title': n.title,
                'message': n.message,
                'is_read': n.is_read,
                'created_at': n.created_at.isoformat(),
            } for n in notices
        ],
    })


@require_POST
def notification_read_view(request, pk):
    if not request.user.is_authenticated:
        return _signed_out()
    # Matches a notice that is already read too, so opening it twice is not an error.
    if not Notification.objects.filter(pk=pk, recipient=request.user).update(is_read=True):
        return JsonResponse({'error': 'This notice could not be found.'}, status=404)
    return JsonResponse({'unread_count': _unread_count(request.user)})


@require_POST
def notification_read_all_view(request):
    if not request.user.is_authenticated:
        return _signed_out()
    mark_all_notifications_as_read(request.user)
    return JsonResponse({'unread_count': 0})
