"""Technician inspection findings and diagnosis report models."""

from django.conf import settings
from django.db import models

from apps.repairs.models import RepairRequest
from common.models import TimeStampedModel


def diagnosis_image_upload_path(instance, filename: str) -> str:
    return f"private/diagnosis/{instance.diagnosis.repair_request_id}/{filename}"


class Diagnosis(TimeStampedModel):
    repair_request = models.OneToOneField(
        RepairRequest,
        on_delete=models.CASCADE,
        related_name="diagnosis",
    )
    technician = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="diagnoses_authored",
    )
    diagnosis_summary = models.TextField()
    identified_faults = models.JSONField(default=list)
    recommended_repair = models.TextField()
    required_parts_notes = models.TextField(blank=True, default="")
    estimated_completion_date = models.DateField(null=True, blank=True)

    def __str__(self) -> str:
        return f"Diagnosis<{self.repair_request.reference_code}>"


class DiagnosisImage(TimeStampedModel):
    diagnosis = models.ForeignKey(
        Diagnosis,
        on_delete=models.CASCADE,
        related_name="images",
    )
    image = models.ImageField(upload_to=diagnosis_image_upload_path)
    caption = models.CharField(max_length=200, blank=True, default="")
    file_size = models.PositiveIntegerField(default=0)
    content_type = models.CharField(max_length=60, blank=True, default="")
