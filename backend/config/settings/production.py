"""Production settings for Fixora with strict security hardening."""

import os

from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa: F403, F401

DEBUG = False

if SECRET_KEY == "insecure-dev-key-change-in-production":  # noqa: F405
    raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set in production.")

if DATABASES["default"]["ENGINE"].endswith("sqlite3"):  # noqa: F405
    raise ImproperlyConfigured("SQLite is not permitted in production. Configure PostgreSQL DATABASE_URL.")

SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = os.environ.get("SECURE_SSL_REDIRECT", "True").lower() == "true"
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"

CELERY_TASK_ALWAYS_EAGER = not bool(os.environ.get("REDIS_URL"))
PAYMENT_SANDBOX_MODE = os.environ.get("PAYMENT_SANDBOX_MODE", "False").lower() == "true"
MESSAGING_SANDBOX_MODE = os.environ.get("MESSAGING_SANDBOX_MODE", "False").lower() == "true"
GOOGLE_OAUTH_SANDBOX_MODE = False

# Production API surface minimization (disable browsable API & restrict OpenAPI schema)
REST_FRAMEWORK = {  # noqa: F405
    **REST_FRAMEWORK,  # noqa: F405
    "DEFAULT_RENDERER_CLASSES": ("rest_framework.renderers.JSONRenderer",),
}
SPECTACULAR_SETTINGS = {  # noqa: F405
    **SPECTACULAR_SETTINGS,  # noqa: F405
    "SERVE_PERMISSIONS": ["rest_framework.permissions.IsAdminUser"],
}
