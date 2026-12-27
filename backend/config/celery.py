"""Celery configuration for Fixora asynchronous task processing."""

import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.development")

app = Celery("fixora")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()
