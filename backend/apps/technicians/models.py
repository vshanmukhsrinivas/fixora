"""Technician profile, skills, availability, and service area coverage."""

from django.conf import settings
from django.db import models

from apps.devices.models import DeviceCategory, ServiceArea
from common.models import TimeStampedModel


class TechnicianProfile(TimeStampedModel):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="technician_profile",
    )
    employee_code = models.CharField(max_length=30, unique=True)
    skills = models.ManyToManyField(DeviceCategory, blank=True, related_name="technicians")
    service_areas = models.ManyToManyField(ServiceArea, blank=True, related_name="technicians")
    bio = models.TextField(blank=True, default="")
    years_experience = models.PositiveIntegerField(default=1)
    is_available = models.BooleanField(default=True, db_index=True)
    max_concurrent_jobs = models.PositiveIntegerField(default=5)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.user.full_name} ({self.employee_code})"
