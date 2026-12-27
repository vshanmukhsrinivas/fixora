"""In-app notification records and multi-channel delivery logs (Email, WhatsApp, SMS)."""

from django.conf import settings
from django.db import models

from apps.repairs.models import RepairRequest
from common.models import TimeStampedModel


class Notification(TimeStampedModel):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    repair_request = models.ForeignKey(
        RepairRequest,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="notifications",
    )
    event_type = models.CharField(max_length=50, db_index=True)
    title = models.CharField(max_length=200)
    message = models.TextField()
    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)
    idempotency_key = models.CharField(max_length=150, unique=True, null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Notification<{self.user.email}: {self.event_type}>"


class NotificationDelivery(TimeStampedModel):
    """Per-channel acknowledgement/progress delivery audit record."""

    class Channel(models.TextChoices):
        IN_APP = "IN_APP", "Dashboard / In-App"
        EMAIL = "EMAIL", "Email"
        WHATSAPP = "WHATSAPP", "WhatsApp"
        SMS = "SMS", "SMS"

    class DeliveryStatus(models.TextChoices):
        SENT = "SENT", "Sent"
        FAILED = "FAILED", "Failed"
        SKIPPED = "SKIPPED", "Skipped"

    notification = models.ForeignKey(
        Notification,
        on_delete=models.CASCADE,
        related_name="deliveries",
    )
    channel = models.CharField(max_length=20, choices=Channel.choices, db_index=True)
    recipient = models.CharField(max_length=180)
    status = models.CharField(max_length=20, choices=DeliveryStatus.choices, default=DeliveryStatus.SENT)
    provider = models.CharField(max_length=40, default="fixora-sandbox")
    provider_message_id = models.CharField(max_length=120, blank=True, default="")
    message_preview = models.TextField(blank=True, default="")
    error_detail = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["created_at"]
        verbose_name_plural = "Notification Deliveries"
