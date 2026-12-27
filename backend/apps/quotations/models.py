"""Versioned repair quotations and itemized breakdown models."""

from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.repairs.models import RepairRequest
from common.models import TimeStampedModel


class Quotation(TimeStampedModel):
    class QuotationStatus(models.TextChoices):
        PENDING_APPROVAL = "PENDING_APPROVAL", "Pending Customer Approval"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"
        CLARIFICATION_REQUESTED = "CLARIFICATION_REQUESTED", "Clarification Requested"
        SUPERSEDED = "SUPERSEDED", "Superseded"

    repair_request = models.ForeignKey(
        RepairRequest,
        on_delete=models.CASCADE,
        related_name="quotations",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="quotations_created",
    )
    version = models.PositiveIntegerField()
    status = models.CharField(
        max_length=30,
        choices=QuotationStatus.choices,
        default=QuotationStatus.PENDING_APPROVAL,
        db_index=True,
    )
    parts_cost = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    labour_cost = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    tax_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    other_charges = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    total_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))

    estimated_completion_date = models.DateField(null=True, blank=True)
    valid_until = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True, default="")
    customer_note = models.TextField(blank=True, default="")
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-version"]
        constraints = [
            models.UniqueConstraint(
                fields=["repair_request", "version"],
                name="unique_quotation_version_per_repair",
            )
        ]

    def __str__(self) -> str:
        return f"{self.repair_request.reference_code} v{self.version} ({self.status})"


class QuotationItem(TimeStampedModel):
    class ItemType(models.TextChoices):
        PART = "PART", "Replacement Part"
        LABOUR = "LABOUR", "Labour"
        TAX = "TAX", "Tax / GST"
        OTHER = "OTHER", "Other Charge"

    quotation = models.ForeignKey(
        Quotation,
        on_delete=models.CASCADE,
        related_name="items",
    )
    item_type = models.CharField(max_length=20, choices=ItemType.choices)
    description = models.CharField(max_length=255)
    quantity = models.PositiveIntegerField(default=1)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    line_total = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        ordering = ["created_at"]
