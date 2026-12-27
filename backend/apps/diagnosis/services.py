"""Business logic for submitting and updating technician diagnosis reports."""

import logging

from django.db import transaction
from rest_framework.exceptions import PermissionDenied

from apps.notifications.services import create_notification
from apps.repairs.models import RepairRequest, RepairStatusHistory
from apps.repairs.state_machine import TERMINAL_STATUSES, RepairStatus
from common.exceptions import BusinessRuleViolation
from common.validators import validate_uploaded_image

from .models import Diagnosis, DiagnosisImage

logger = logging.getLogger("fixora.diagnosis")


@transaction.atomic
def upsert_diagnosis(*, repair_id, technician_user, validated_data: dict) -> Diagnosis:
    """Create or update the inspection diagnosis report for an assigned repair."""
    repair = RepairRequest.objects.select_for_update().select_related("customer").get(pk=repair_id)

    if technician_user.role == "TECHNICIAN" and repair.assigned_technician_id != technician_user.id:
        raise PermissionDenied("Only the assigned technician can submit a diagnosis for this repair.")
    if technician_user.role not in ("TECHNICIAN", "ADMIN") and not technician_user.is_superuser:
        raise PermissionDenied("Unauthorized to submit diagnosis.")
    if repair.status in TERMINAL_STATUSES:
        raise BusinessRuleViolation("Cannot record diagnosis for a closed or terminated repair.")

    est_date = validated_data.get("estimated_completion_date")
    diagnosis, created = Diagnosis.objects.update_or_create(
        repair_request=repair,
        defaults={
            "technician": technician_user,
            "diagnosis_summary": validated_data["diagnosis_summary"].strip(),
            "identified_faults": validated_data.get("identified_faults", []),
            "recommended_repair": validated_data["recommended_repair"].strip(),
            "required_parts_notes": validated_data.get("required_parts_notes", "").strip(),
            "estimated_completion_date": est_date,
        },
    )

    if est_date and repair.estimated_completion_date != est_date:
        repair.estimated_completion_date = est_date
        repair.save(update_fields=["estimated_completion_date", "updated_at"])

    if repair.status in (RepairStatus.TECHNICIAN_ASSIGNED, RepairStatus.DEVICE_RECEIVED):
        prev = repair.status
        repair.status = RepairStatus.DIAGNOSIS_IN_PROGRESS
        repair.save(update_fields=["status", "updated_at"])
        RepairStatusHistory.objects.create(
            repair_request=repair,
            from_status=prev,
            to_status=RepairStatus.DIAGNOSIS_IN_PROGRESS,
            changed_by=technician_user,
            note="Technician submitted inspection and diagnosis findings.",
        )

    create_notification(
        user=repair.customer,
        repair_request=repair,
        event_type="DIAGNOSIS_COMPLETED",
        title=f"Diagnosis Report Available for {repair.reference_code}",
        message="Your technician has completed device inspection. Check your diagnosis report.",
        idempotency_key=f"diagnosis:{diagnosis.id}:updated:{int(diagnosis.updated_at.timestamp())}",
    )

    logger.info("Diagnosis %s for repair=%s", "created" if created else "updated", repair.reference_code)
    return diagnosis


@transaction.atomic
def attach_diagnosis_images(*, diagnosis: Diagnosis, user, files: list, caption: str = "") -> list[DiagnosisImage]:
    repair = diagnosis.repair_request
    if user.role == "TECHNICIAN" and repair.assigned_technician_id != user.id:
        raise PermissionDenied("Only the assigned technician can upload inspection images.")
    if user.role not in ("TECHNICIAN", "ADMIN") and not user.is_superuser:
        raise PermissionDenied("Unauthorized to upload inspection images.")

    created = []
    for f in files:
        validate_uploaded_image(f)
        created.append(
            DiagnosisImage.objects.create(
                diagnosis=diagnosis,
                image=f,
                caption=caption,
                file_size=f.size,
                content_type=getattr(f, "content_type", ""),
            )
        )
    return created
