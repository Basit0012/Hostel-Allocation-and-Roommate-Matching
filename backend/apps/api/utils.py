"""
Shared helpers for the JSON API views.
"""
import json


def parse_json_object(request) -> dict:
    """
    Return the request body as a dict.

    Falls back to form data when the body is not JSON. A JSON body that is not an
    object (a list, number or string) becomes an empty dict, so callers report
    their normal "field is required" error instead of crashing.
    """
    try:
        body = json.loads(request.body.decode('utf-8'))
    except (ValueError, UnicodeDecodeError):
        return request.POST.dict()
    return body if isinstance(body, dict) else {}


def text_field(body: dict, *names: str) -> str:
    """First non-empty value among ``names`` as stripped text. Numbers are accepted."""
    for name in names:
        value = body.get(name)
        if isinstance(value, (str, int)) and not isinstance(value, bool) and str(value).strip():
            return str(value).strip()
    return ''


def number(value):
    """Decimal to float, so money reaches the browser as a JSON number, not a string."""
    return float(value) if value is not None else None


def error_text(exc) -> str:
    """Readable text for a Django ValidationError (never the ``['...']`` repr)."""
    messages = getattr(exc, 'messages', None)
    return ' '.join(str(m) for m in messages) if messages else str(exc)
