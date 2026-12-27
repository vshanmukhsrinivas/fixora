"""Razorpay order creation, server-side HMAC signature verification, refunds, and invoice generation."""

import hashlib
import hmac
import logging
import secrets
from decimal import Decimal

import razorpay
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.notifications.services import create_notification
from apps.quotations.models import Quotation
from apps.repairs.models import RepairRequest
from common.exceptions import BusinessRuleViolation

from .models import Invoice, Payment

logger = logging.getLogger("fixora.payments")


def _get_razorpay_client():
    key_id = getattr(settings, "RAZORPAY_KEY_ID", "")
    key_secret = getattr(settings, "RAZORPAY_KEY_SECRET", "")
    if key_id and key_secret and not key_id.startswith("rzp_test_fixora_"):
        return razorpay.Client(auth=(key_id, key_secret))
    return None


def compute_razorpay_signature(order_id: str, payment_id: str, secret: str) -> str:
    payload = f"{order_id}|{payment_id}".encode()
    return hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()


def _generate_invoice_number() -> str:
    year = timezone.now().year
    for _ in range(10):
        candidate = f"INV-{year}-{secrets.token_hex(3).upper()}"
        if not Invoice.objects.filter(invoice_number=candidate).exists():
            return candidate
    return f"INV-{year}-{secrets.token_hex(5).upper()}"


@transaction.atomic
def create_payment_order(*, repair_id, customer_user, method: str = Payment.PaymentMethod.UPI) -> dict:
    """Create a Razorpay order for the repair's currently approved quotation."""
    repair = RepairRequest.objects.select_for_update().get(pk=repair_id)
    if repair.customer_id != customer_user.id:
        raise PermissionDenied("You can only pay for your own repair requests.")

    quotation = (
        repair.quotations.filter(status=Quotation.QuotationStatus.APPROVED)
        .order_by("-version")
        .first()
    )
    if not quotation:
        raise BusinessRuleViolation(
            "An approved quotation is required before initiating payment."
        )

    if Payment.objects.filter(
        repair_request=repair,
        quotation=quotation,
        status=Payment.PaymentStatus.SUCCESS,
    ).exists():
        raise BusinessRuleViolation("This quotation has already been paid.")

    amount_paise = int((quotation.total_amount * Decimal("100")).to_integral_value())
    if amount_paise <= 0:
        raise BusinessRuleViolation("Quotation total amount must be greater than zero.")

    client = _get_razorpay_client()
    sandbox_mode = getattr(settings, "PAYMENT_SANDBOX_MODE", False)

    if client is not None:
        order = client.order.create(
            {
                "amount": amount_paise,
                "currency": "INR",
                "receipt": repair.reference_code,
                "notes": {
                    "repair_reference": repair.reference_code,
                    "quotation_version": str(quotation.version),
                },
            }
        )
        gateway_order_id = order["id"]
    elif sandbox_mode:
        gateway_order_id = f"order_sandbox_{secrets.token_hex(8)}"
    else:
        raise BusinessRuleViolation("Payment gateway credentials are not configured.")

    payment = Payment.objects.create(
        repair_request=repair,
        quotation=quotation,
        customer=customer_user,
        amount=quotation.total_amount,
        currency="INR",
        gateway="RAZORPAY",
        method=method,
        gateway_order_id=gateway_order_id,
        status=Payment.PaymentStatus.PENDING,
    )

    logger.info(
        "Created payment order=%s repair=%s amount=%s",
        gateway_order_id,
        repair.reference_code,
        quotation.total_amount,
    )
    return {
        "payment": payment,
        "razorpay_key_id": getattr(settings, "RAZORPAY_KEY_ID", "") or "rzp_test_sandbox",
        "order_id": gateway_order_id,
        "amount_paise": amount_paise,
        "currency": "INR",
        "sandbox_mode": client is None and sandbox_mode,
    }


@transaction.atomic
def verify_payment_signature(
    *,
    customer_user,
    gateway_order_id: str,
    gateway_payment_id: str,
    gateway_signature: str,
    method: str | None = None,
) -> tuple[Payment, Invoice]:
    """Verify Razorpay HMAC signature server-side, mark payment SUCCESS, and issue Invoice."""
    payment = (
        Payment.objects.select_for_update()
        .select_related("repair_request", "quotation", "customer")
        .filter(gateway_order_id=gateway_order_id)
        .first()
    )
    if not payment:
        raise ValidationError({"gateway_order_id": "Payment order not found."})

    if payment.customer_id != customer_user.id and customer_user.role != "ADMIN":
        raise PermissionDenied("You are not authorized to verify this payment.")

    if payment.status == Payment.PaymentStatus.SUCCESS and hasattr(payment, "invoice"):
        return payment, payment.invoice

    secret = getattr(settings, "RAZORPAY_KEY_SECRET", "") or "sandbox_secret"
    expected = compute_razorpay_signature(gateway_order_id, gateway_payment_id, secret)

    if not hmac.compare_digest(expected, gateway_signature):
        payment.status = Payment.PaymentStatus.FAILED
        payment.gateway_payment_id = gateway_payment_id
        payment.failure_reason = "Invalid payment gateway signature."
        payment.save(update_fields=["status", "gateway_payment_id", "failure_reason", "updated_at"])
        logger.warning("Payment signature verification failed for order=%s", gateway_order_id)
        raise BusinessRuleViolation("Payment verification failed: invalid gateway signature.")

    payment.status = Payment.PaymentStatus.SUCCESS
    payment.gateway_payment_id = gateway_payment_id
    payment.gateway_signature = gateway_signature
    if method:
        payment.method = method
    payment.paid_at = timezone.now()
    payment.save(
        update_fields=[
            "status",
            "gateway_payment_id",
            "gateway_signature",
            "method",
            "paid_at",
            "updated_at",
        ]
    )

    quotation = payment.quotation
    repair = payment.repair_request
    items_snapshot = [
        {
            "item_type": item.item_type,
            "description": item.description,
            "quantity": item.quantity,
            "unit_price": str(item.unit_price),
            "line_total": str(item.line_total),
        }
        for item in quotation.items.all()
    ]
    subtotal = quotation.parts_cost + quotation.labour_cost + quotation.other_charges

    invoice, _ = Invoice.objects.get_or_create(
        payment=payment,
        defaults={
            "invoice_number": _generate_invoice_number(),
            "repair_request": repair,
            "customer_name": repair.contact_name or repair.customer.full_name,
            "customer_email": repair.contact_email or repair.customer.email,
            "billing_address": repair.address_snapshot,
            "line_items": items_snapshot,
            "subtotal": subtotal,
            "tax_amount": quotation.tax_amount,
            "total_amount": payment.amount,
        },
    )

    create_notification(
        user=repair.customer,
        repair_request=repair,
        event_type="PAYMENT_RECEIVED",
        title=f"Payment Received ({repair.reference_code})",
        message=f"Payment of ₹{payment.amount} verified. Invoice {invoice.invoice_number} is ready.",
        idempotency_key=f"payment:{payment.id}:success",
    )

    logger.info("Payment verified order=%s invoice=%s", gateway_order_id, invoice.invoice_number)
    return payment, invoice


@transaction.atomic
def mark_payment_failed(*, customer_user, gateway_order_id: str, reason: str = "") -> Payment:
    payment = Payment.objects.select_for_update().filter(gateway_order_id=gateway_order_id).first()
    if not payment:
        raise ValidationError({"gateway_order_id": "Payment order not found."})
    if payment.customer_id != customer_user.id and customer_user.role != "ADMIN":
        raise PermissionDenied("Unauthorized.")
    if payment.status == Payment.PaymentStatus.SUCCESS:
        raise BusinessRuleViolation("Cannot mark a successful payment as failed.")

    payment.status = Payment.PaymentStatus.FAILED
    payment.failure_reason = reason.strip() or "Payment failed or cancelled by user."
    payment.save(update_fields=["status", "failure_reason", "updated_at"])
    return payment


@transaction.atomic
def refund_payment(*, payment_id, admin_user, reason: str) -> Payment:
    if admin_user.role != "ADMIN" and not admin_user.is_superuser:
        raise PermissionDenied("Only administrators can issue refunds.")
    payment = Payment.objects.select_for_update().select_related("repair_request").get(pk=payment_id)
    if payment.status != Payment.PaymentStatus.SUCCESS:
        raise BusinessRuleViolation("Only successful payments can be refunded.")
    if not reason.strip():
        raise ValidationError({"reason": "Refund reason is required."})

    client = _get_razorpay_client()
    if client is not None and payment.gateway_payment_id:
        refund_resp = client.payment.refund(payment.gateway_payment_id, {"notes": {"reason": reason}})
        refund_ref = refund_resp.get("id", f"rfnd_{secrets.token_hex(6)}")
    else:
        refund_ref = f"rfnd_sandbox_{secrets.token_hex(6)}"

    payment.status = Payment.PaymentStatus.REFUNDED
    payment.refund_reference = refund_ref
    payment.refund_reason = reason.strip()
    payment.refunded_at = timezone.now()
    payment.save(update_fields=["status", "refund_reference", "refund_reason", "refunded_at", "updated_at"])

    create_notification(
        user=payment.customer,
        repair_request=payment.repair_request,
        event_type="PAYMENT_REFUNDED",
        title=f"Refund Processed ({payment.repair_request.reference_code})",
        message=f"A refund of ₹{payment.amount} (Ref: {refund_ref}) has been initiated.",
        idempotency_key=f"payment:{payment.id}:refunded",
    )
    logger.info("Refunded payment=%s ref=%s by admin=%s", payment.id, refund_ref, admin_user.id)
    return payment
