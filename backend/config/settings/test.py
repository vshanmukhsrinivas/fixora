"""Test settings for fast, isolated automated test execution."""

import tempfile

from .base import *  # noqa: F403, F401

DEBUG = False
SECRET_KEY = "test-only-secret-key-not-used-in-production"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}

PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]

EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
CELERY_TASK_ALWAYS_EAGER = True
CELERY_TASK_EAGER_PROPAGATES = True
PAYMENT_SANDBOX_MODE = True
RAZORPAY_KEY_ID = "rzp_test_fixora_123"
RAZORPAY_KEY_SECRET = "rzp_test_secret_fixora_456"
MEDIA_ROOT = tempfile.mkdtemp(prefix="fixora_test_media_")

# Relax throttling in tests except where explicitly tested
REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"] = {  # noqa: F405
    "anon": "10000/minute",
    "user": "10000/minute",
    "login": "10000/minute",
    "register": "10000/minute",
    "password_reset": "10000/minute",
    "booking": "10000/minute",
    "upload": "10000/minute",
    "coverage": "10000/minute",
    "triage_estimate": "10000/minute",
    "contact": "10000/minute",
    "support_review": "10000/minute",
    "payment": "10000/minute",
    "quotation": "10000/minute",
    "profile": "10000/minute",
    "chatbot": "10000/minute",
}
