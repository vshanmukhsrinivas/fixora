"""Development settings for Fixora."""

import os

from .base import *  # noqa: F403, F401

DEBUG = True
ALLOWED_HOSTS = ["*"]

# Allow SQLite fallback in local dev ONLY when explicitly enabled or Postgres unavailable
if os.environ.get("USE_SQLITE", "false").lower() == "true":
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",  # noqa: F405
        }
    }

# Execute Celery tasks synchronously in local dev when no broker is required
CELERY_TASK_ALWAYS_EAGER = os.environ.get("CELERY_TASK_ALWAYS_EAGER", "true").lower() == "true"
CELERY_TASK_EAGER_PROPAGATES = True

# In dev, allow sandbox payments if Razorpay keys aren't provided
PAYMENT_SANDBOX_MODE = os.environ.get("PAYMENT_SANDBOX_MODE", "true").lower() == "true"
