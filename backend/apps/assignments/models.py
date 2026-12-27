"""Technician assignment and reassignment audit records."""

from django.conf import settings
from django.db import models

from apps.repairs.models import RepairRequest
from common.models import TimeStampedModel


class RepairAssignment(TimeStampedModel):
    class AssignmentStatus(models.TextChoices):
        PENDING = "PENDING", "Pending Acceptance"
        ACCEPTED = "ACCEPTED", "Accepted"
        REJECTED = "REJECTED", "Rejected"
        REASSIGNED = "REASSIGNED", "Reassigned"

    repair_request = models.ForeignKey(
        RepairRequest,
        on_delete=models.CASCADE,
        related_name="assignments",
    )
    technician = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="repair_assignments",
    )
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="assigned_jobs_created",
    )
    status = models.CharField(
        max_length=20,
        choices=AssignmentStatus.choices,
        default=AssignmentStatus.PENDING,
        db_index=True,
    )
    note = models.TextField(blank=True, default="")
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.repair_request.reference_code} -> {self.technician.full_name} ({self.status})"
