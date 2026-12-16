"""
Test settings: always an in-memory SQLite database.

Tests must never connect to the database named in .env (DATABASE_URL may point
at a shared or production server).
"""
from .development import *  # noqa: F401, F403

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': ':memory:',
    }
}

# Fast hashing keeps the suite quick; production hashers are unchanged.
PASSWORD_HASHERS = ['django.contrib.auth.hashers.MD5PasswordHasher']
