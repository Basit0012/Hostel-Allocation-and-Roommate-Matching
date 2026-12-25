"""
Production settings for Hostel Allocation & Roommate Matching System.
Tailored for Railway / Render Web Service + Supabase PostgreSQL + Vercel React SPA.
"""
import os
from .base import *  # noqa: F401, F403

DEBUG = False

# Strict Secret Key validation
SECRET_KEY = os.getenv('SECRET_KEY') or os.getenv('DJANGO_SECRET_KEY')
if not SECRET_KEY:
    raise ValueError("SECRET_KEY environment variable must be set in production!")

# Without this, a missing DATABASE_URL would silently store everything in a file that the host deletes on each deploy
if DATABASES['default']['ENGINE'].endswith('sqlite3'):  # noqa: F405
    raise ValueError("DATABASE_URL must be set to a PostgreSQL database in production!")

# The demo password is printed in the public README
DEMO_PASSWORD_ALLOWED = False

# Local development addresses have no place in production
CORS_ALLOWED_ORIGINS = [o for o in CORS_ALLOWED_ORIGINS if not o.startswith('http://')]  # noqa: F405
CSRF_TRUSTED_ORIGINS = [o for o in CSRF_TRUSTED_ORIGINS if not o.startswith('http://')]  # noqa: F405

# Host Configuration (Railway, Render, & Custom Hosts)
RENDER_HOSTNAME = os.getenv('RENDER_EXTERNAL_HOSTNAME')
if RENDER_HOSTNAME:
    if RENDER_HOSTNAME not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(RENDER_HOSTNAME)
    render_origin = f'https://{RENDER_HOSTNAME}'
    if render_origin not in CSRF_TRUSTED_ORIGINS:
        CSRF_TRUSTED_ORIGINS.append(render_origin)

RAILWAY_DOMAIN = os.getenv('RAILWAY_PUBLIC_DOMAIN')
if RAILWAY_DOMAIN:
    if RAILWAY_DOMAIN not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(RAILWAY_DOMAIN)
    railway_origin = f'https://{RAILWAY_DOMAIN}'
    if railway_origin not in CSRF_TRUSTED_ORIGINS:
        CSRF_TRUSTED_ORIGINS.append(railway_origin)

if os.getenv('RAILWAY_ENVIRONMENT') or os.getenv('RAILWAY_SERVICE_ID') or RAILWAY_DOMAIN:
    for railway_host in ('.up.railway.app', 'healthcheck.railway.app'):
        if railway_host not in ALLOWED_HOSTS:
            ALLOWED_HOSTS.append(railway_host)

if os.getenv('VERCEL'):
    if '.vercel.app' not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append('.vercel.app')

for env_var in ('ALLOWED_HOSTS', 'DJANGO_ALLOWED_HOSTS'):
    for host in os.getenv(env_var, '').split(','):
        host = host.strip()
        if host and host not in ALLOWED_HOSTS:
            ALLOWED_HOSTS.append(host)

# Frontend Integration. FRONTEND_URL is the exact site address, e.g. https://my-hostel.vercel.app
FRONTEND_URL = os.getenv('FRONTEND_URL', '').strip().rstrip('/')
if FRONTEND_URL:
    if FRONTEND_URL not in CORS_ALLOWED_ORIGINS:
        CORS_ALLOWED_ORIGINS.append(FRONTEND_URL)
    if FRONTEND_URL not in CSRF_TRUSTED_ORIGINS:
        CSRF_TRUSTED_ORIGINS.append(FRONTEND_URL)

# Reverse Proxy SSL Header (Railway & Render terminate SSL at edge proxy)
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SECURE_SSL_REDIRECT = os.getenv('SECURE_SSL_REDIRECT', 'True').lower() in ('true', '1')
# Exempt internal HTTP health checks (Railway probes /api/health/ directly over HTTP)
SECURE_REDIRECT_EXEMPT = [r'^api/health/?$']

# Cross-Domain Cookie Protections (Required for Decoupled Vercel <-> Render)
SESSION_COOKIE_SAMESITE = 'None'
CSRF_COOKIE_SAMESITE = 'None'
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = False

# Security headers & protections
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = 'DENY'

# HTTP Strict Transport Security (HSTS)
SECURE_HSTS_SECONDS = 31536000  # 1 year
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True

# Supabase Connection Pooler optimization (port 6543)
if 'DATABASE_URL' in os.environ and '6543' in os.environ.get('DATABASE_URL', ''):
    DATABASES['default']['CONN_MAX_AGE'] = 0

# A transaction pooler (Neon's "-pooler" address) cannot keep a cursor open between queries
if '-pooler.' in os.environ.get('DATABASE_URL', ''):
    DATABASES['default']['DISABLE_SERVER_SIDE_CURSORS'] = True  # noqa: F405

# Email Configuration for Production (SMTP / Transactional Email Provider via Django 6.1 MAILERS)
_email_backend = os.getenv('EMAIL_BACKEND', '')
if not _email_backend or 'console' in _email_backend:
    # Without credentials nothing can be delivered: skip mail instead of waiting on a server that refuses it.
    _email_backend = (
        'django.core.mail.backends.smtp.EmailBackend' if os.getenv('EMAIL_HOST_PASSWORD')
        else 'django.core.mail.backends.dummy.EmailBackend'
    )

MAILERS = {
    'default': {
        'BACKEND': _email_backend,
        # Django 6.1 reads connection details from OPTIONS only, and other backends refuse them.
        'OPTIONS': {
            'host': os.getenv('EMAIL_HOST', 'smtp.sendgrid.net'),
            'port': int(os.getenv('EMAIL_PORT', 587)),
            'use_tls': os.getenv('EMAIL_USE_TLS', 'True').lower() in ('true', '1'),
            'username': os.getenv('EMAIL_HOST_USER', ''),
            'password': os.getenv('EMAIL_HOST_PASSWORD', ''),
            'timeout': 10,
        } if _email_backend.endswith('smtp.EmailBackend') else {},
    },
}

# Production logging to stdout (Render log stream)
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'production': {
            'format': '%(asctime)s [%(levelname)s] %(name)s: %(message)s',
        },
    },
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
            'formatter': 'production',
        },
    },
    'root': {
        'handlers': ['console'],
        'level': 'WARNING',
    },
    'loggers': {
        'apps': {
            'handlers': ['console'],
            'level': 'INFO',
            'propagate': False,
        },
        'django.request': {
            'handlers': ['console'],
            'level': 'ERROR',
            'propagate': False,
        },
    },
}
