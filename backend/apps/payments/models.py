"""Payment transactions and immutable billing invoices."""

from django.conf import settings
from django.db import models

from apps.quotations.models import Quotation
from apps.repairs.models import RepairRequest
from common.models import TimeStampedModel


class Payment(TimeStampedModel):
    class PaymentStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        SUCCESS = "SUCCESS", "Success"
        FAILED = "FAILED", "Failed"
        REFUNDED = "REFUNDED", "Refunded"

    class PaymentMethod(models.TextChoices):
        UPI = "UPI", "UPI"
        CARD = "CARD", "Card"
        NETBANKING = "NETBANKING", "Net Banking"
        WALLET = "WALLET", "Wallet"
        OTHER = "OTHER", "Other"

    repair_request = models.ForeignKey(
        RepairRequest,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    quotation = models.ForeignKey(
        Quotation,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=10, default="INR")
    gateway = models.CharField(max_length=30, default="RAZORPAY")
    method = models.CharField(
        max_length=20,
        choices=PaymentMethod.choices,
        default=PaymentMethod.UPI,
    )
    gateway_order_id = models.CharField(max_length=100, unique=True, db_index=True)
    gateway_payment_id = models.CharField(max_length=100, blank=True, default="", db_index=True)
    gateway_signature = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
        db_index=True,
    )
    failure_reason = models.TextField(blank=True, default="")
    refund_reference = models.CharField(max_length=100, blank=True, default="")
    refund_reason = models.TextField(blank=True, default="")
    paid_at = models.DateTimeField(null=True, blank=True)
    refunded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Payment<{self.gateway_order_id}: {self.amount} {self.status}>"


class Invoice(TimeStampedModel):
    """Immutable billing invoice generated upon server-verified payment success."""

    invoice_number = models.CharField(max_length=32, unique=True, db_index=True)
    payment = models.OneToOneField(
        Payment,
        on_delete=models.PROTECT,
        related_name="invoice",
    )
    repair_request = models.ForeignKey(
        RepairRequest,
        on_delete=models.PROTECT,
        related_name="invoices",
    )
    customer_name = models.CharField(max_length=150)
    customer_email = models.EmailField()
    billing_address = models.JSONField(default=dict, blank=True)
    line_items = models.JSONField(default=list)
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    tax_amount = models.DecimalField(max_digits=10, decimal_places=2)
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    issued_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-issued_at"]

    def __str__(self) -> str:
        return f"{self.invoice_number} ({self.repair_request.reference_code})"
