"""Customer reviews, support tickets/complaints, and public contact inquiries."""

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.repairs.models import RepairRequest
from common.models import TimeStampedModel


class Review(TimeStampedModel):
    repair_request = models.OneToOneField(
        RepairRequest,
        on_delete=models.CASCADE,
        related_name="review",
    )
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="reviews",
    )
    technician = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="technician_reviews",
    )
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    technician_rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)],
        null=True,
        blank=True,
    )
    comment = models.TextField(blank=True, default="")
    technician_comment = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Review<{self.repair_request.reference_code}: {self.rating}/5>"


class RepairEscalation(TimeStampedModel):
    """Issue escalation raised by a Customer or Technician to the repair's monitoring Supervisor."""

    class EscalationStatus(models.TextChoices):
        OPEN = "OPEN", "Open"
        UNDER_REVIEW = "UNDER_REVIEW", "Under Supervisor Review"
        RESOLVED = "RESOLVED", "Resolved"

    class EscalationPriority(models.TextChoices):
        LOW = "LOW", "Low"
        MEDIUM = "MEDIUM", "Medium"
        HIGH = "HIGH", "High"
        CRITICAL = "CRITICAL", "Critical"

    class EscalationCategory(models.TextChoices):
        DELAY = "DELAY", "Repair Delay"
        QUALITY = "QUALITY", "Repair Quality"
        PARTS_ISSUE = "PARTS_ISSUE", "Spare Parts Issue"
        PRICING_DISPUTE = "PRICING_DISPUTE", "Quotation / Pricing"
        CUSTOMER_UNREACHABLE = "CUSTOMER_UNREACHABLE", "Customer Unreachable"
        TECHNICAL_BLOCKER = "TECHNICAL_BLOCKER", "Technical Blocker"
        OTHER = "OTHER", "Other"

    escalation_code = models.CharField(max_length=24, unique=True, db_index=True)
    repair_request = models.ForeignKey(
        RepairRequest,
        on_delete=models.CASCADE,
        related_name="escalations",
    )
    raised_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="raised_escalations",
    )
    raised_by_role = models.CharField(max_length=20)
    supervisor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_escalations",
    )
    category = models.CharField(
        max_length=25,
        choices=EscalationCategory.choices,
        default=EscalationCategory.OTHER,
    )
    priority = models.CharField(
        max_length=15,
        choices=EscalationPriority.choices,
        default=EscalationPriority.HIGH,
    )
    subject = models.CharField(max_length=200)
    description = models.TextField()
    status = models.CharField(
        max_length=20,
        choices=EscalationStatus.choices,
        default=EscalationStatus.OPEN,
        db_index=True,
    )
    supervisor_notes = models.TextField(blank=True, default="")
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resolved_escalations",
    )
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Escalation<{self.escalation_code}: {self.status}>"


class SupportTicket(TimeStampedModel):
    class TicketStatus(models.TextChoices):
        OPEN = "OPEN", "Open"
        IN_PROGRESS = "IN_PROGRESS", "In Progress"
        RESOLVED = "RESOLVED", "Resolved"
        CLOSED = "CLOSED", "Closed"

    class TicketCategory(models.TextChoices):
        DELAY = "DELAY", "Repair Delay"
        QUOTATION = "QUOTATION", "Quotation / Pricing"
        PAYMENT = "PAYMENT", "Payment / Refund"
        QUALITY = "QUALITY", "Service Quality"
        OTHER = "OTHER", "Other"

    ticket_code = models.CharField(max_length=24, unique=True, db_index=True)
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="support_tickets",
    )
    repair_request = models.ForeignKey(
        RepairRequest,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="support_tickets",
    )
    category = models.CharField(
        max_length=20,
        choices=TicketCategory.choices,
        default=TicketCategory.OTHER,
    )
    subject = models.CharField(max_length=200)
    description = models.TextField()
    status = models.CharField(
        max_length=20,
        choices=TicketStatus.choices,
        default=TicketStatus.OPEN,
        db_index=True,
    )
    admin_response = models.TextField(blank=True, default="")
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resolved_tickets",
    )
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]


class ContactInquiry(TimeStampedModel):
    """Public contact form messages."""

    name = models.CharField(max_length=120)
    email = models.EmailField()
    phone = models.CharField(max_length=20, blank=True, default="")
    subject = models.CharField(max_length=200)
    message = models.TextField()
