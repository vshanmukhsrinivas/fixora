"""Repair request, reported issues, private damage photos, and status history models."""

from django.conf import settings
from django.db import models

from apps.customers.models import Address
from apps.devices.models import CustomerDevice, SuggestedIssue, TimeSlot
from common.models import TimeStampedModel

from .state_machine import RepairStatus


def repair_image_upload_path(instance, filename: str) -> str:
    return f"private/repairs/{instance.repair_request_id}/{filename}"


class ServiceType(models.TextChoices):
    DOORSTEP_PICKUP = "DOORSTEP_PICKUP", "Doorstep Pickup & Delivery"
    WALK_IN = "WALK_IN", "Walk-in at Repair Centre"
    ON_SITE = "ON_SITE", "On-site Repair"


class NotificationChannel(models.TextChoices):
    AUTO = "AUTO", "Email (if provided) + WhatsApp & SMS"
    EMAIL_ONLY = "EMAIL_ONLY", "Email Only"
    WHATSAPP_SMS = "WHATSAPP_SMS", "WhatsApp & SMS Only"
    ALL = "ALL", "Email, WhatsApp & SMS"


class RepairRequest(TimeStampedModel):
    """Primary repair booking entity."""

    reference_code = models.CharField(max_length=24, unique=True, db_index=True)
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="repair_requests",
    )
    device = models.ForeignKey(
        CustomerDevice,
        on_delete=models.PROTECT,
        related_name="repair_requests",
    )
    service_type = models.CharField(
        max_length=25,
        choices=ServiceType.choices,
        default=ServiceType.DOORSTEP_PICKUP,
    )
    pickup_address = models.ForeignKey(
        Address,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="repair_requests",
    )
    # Immutable address snapshot at booking time so address edits don't mutate historical records
    address_snapshot = models.JSONField(default=dict, blank=True)
    contact_name = models.CharField(max_length=150)
    contact_phone = models.CharField(max_length=20)
    contact_email = models.EmailField(blank=True, default="")
    notification_channel = models.CharField(
        max_length=20,
        choices=NotificationChannel.choices,
        default=NotificationChannel.AUTO,
    )

    scheduled_date = models.DateField(db_index=True)
    time_slot = models.ForeignKey(
        TimeSlot,
        on_delete=models.PROTECT,
        related_name="repair_requests",
    )
    issue_description = models.TextField()
    status = models.CharField(
        max_length=32,
        choices=RepairStatus.choices,
        default=RepairStatus.REQUEST_SUBMITTED,
        db_index=True,
    )
    assigned_technician = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_repairs",
    )
    assigned_supervisor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="supervised_repairs",
    )
    estimated_completion_date = models.DateField(null=True, blank=True)
    is_quotation_approved = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.reference_code} ({self.status})"

    def has_approved_active_quotation(self) -> bool:
        return self.quotations.filter(status="APPROVED").exists()


class RepairIssue(TimeStampedModel):
    """Reported issues (suggested or custom) linked to a repair request."""

    repair_request = models.ForeignKey(
        RepairRequest,
        on_delete=models.CASCADE,
        related_name="issues",
    )
    suggested_issue = models.ForeignKey(
        SuggestedIssue,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    title = models.CharField(max_length=160)
    notes = models.TextField(blank=True, default="")


class RepairImage(TimeStampedModel):
    """Private customer-uploaded photos of the damaged device."""

    repair_request = models.ForeignKey(
        RepairRequest,
        on_delete=models.CASCADE,
        related_name="images",
    )
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="uploaded_repair_images",
    )
    image = models.ImageField(upload_to=repair_image_upload_path)
    caption = models.CharField(max_length=200, blank=True, default="")
    file_size = models.PositiveIntegerField(default=0)
    content_type = models.CharField(max_length=60, blank=True, default="")


class RepairStatusHistory(TimeStampedModel):
    """Immutable audit log of every repair lifecycle status transition."""

    repair_request = models.ForeignKey(
        RepairRequest,
        on_delete=models.CASCADE,
        related_name="status_history",
    )
    from_status = models.CharField(max_length=32, blank=True, default="")
    to_status = models.CharField(max_length=32, choices=RepairStatus.choices)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="repair_status_changes",
    )
    note = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["created_at"]
        verbose_name_plural = "Repair Status Histories"
