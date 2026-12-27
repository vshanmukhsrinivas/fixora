"""Business logic for quotation versioning, decimal costing, and customer approval."""

import logging
from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.db.models import Max
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.notifications.services import create_notification
from apps.repairs.models import RepairRequest, RepairStatusHistory
from apps.repairs.state_machine import TERMINAL_STATUSES, RepairStatus
from common.exceptions import BusinessRuleViolation

from .models import Quotation, QuotationItem

logger = logging.getLogger("fixora.quotations")

TWO_PLACES = Decimal("0.01")


def _quantize(val: Decimal) -> Decimal:
    return val.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


@transaction.atomic
def create_quotation(*, repair_id, actor, items_data: list[dict], tax_rate_percent: Decimal = Decimal("0.00"), estimated_completion_date=None, valid_until=None, notes: str = "") -> Quotation:
    """Create a new versioned quotation, supersede prior active ones, and require approval."""
    repair = (
        RepairRequest.objects.select_for_update()
        .select_related("customer", "assigned_technician")
        .get(pk=repair_id)
    )

    if actor.role == "TECHNICIAN" and repair.assigned_technician_id != actor.id:
        raise PermissionDenied("Only the assigned technician can create a quotation for this repair.")
    if actor.role not in ("TECHNICIAN", "ADMIN") and not actor.is_superuser:
        raise PermissionDenied("Unauthorized to create quotations.")
    if repair.status in TERMINAL_STATUSES:
        raise BusinessRuleViolation("Cannot create a quotation for a closed or terminated repair.")
    if not items_data:
        raise ValidationError({"items": "At least one line item is required."})

    # Supersede all previous non-superseded quotations (auditability preserved!)
    repair.quotations.exclude(status=Quotation.QuotationStatus.SUPERSEDED).update(
        status=Quotation.QuotationStatus.SUPERSEDED
    )

    # Reset approval flag whenever a new/revised quotation is issued
    repair.is_quotation_approved = False

    max_version = repair.quotations.aggregate(max_v=Max("version"))["max_v"] or 0
    next_version = max_version + 1

    parts_cost = Decimal("0.00")
    labour_cost = Decimal("0.00")
    explicit_tax = Decimal("0.00")
    other_charges = Decimal("0.00")
    computed_items: list[QuotationItem] = []

    quotation = Quotation.objects.create(
        repair_request=repair,
        created_by=actor,
        version=next_version,
        status=Quotation.QuotationStatus.PENDING_APPROVAL,
        estimated_completion_date=estimated_completion_date,
        valid_until=valid_until,
        notes=notes.strip(),
    )

    for item in items_data:
        qty = int(item.get("quantity", 1))
        unit_price = _quantize(Decimal(str(item["unit_price"])))
        if qty <= 0 or unit_price < Decimal("0.00"):
            raise ValidationError({"items": "Item quantity must be > 0 and unit_price >= 0."})
        line_total = _quantize(unit_price * qty)
        item_type = item["item_type"]

        if item_type == QuotationItem.ItemType.PART:
            parts_cost += line_total
        elif item_type == QuotationItem.ItemType.LABOUR:
            labour_cost += line_total
        elif item_type == QuotationItem.ItemType.TAX:
            explicit_tax += line_total
        else:
            other_charges += line_total

        computed_items.append(
            QuotationItem(
                quotation=quotation,
                item_type=item_type,
                description=item["description"].strip(),
                quantity=qty,
                unit_price=unit_price,
                line_total=line_total,
            )
        )

    QuotationItem.objects.bulk_create(computed_items)

    subtotal = _quantize(parts_cost + labour_cost + other_charges)
    percentage_tax = (
        _quantize(subtotal * (Decimal(str(tax_rate_percent)) / Decimal("100")))
        if tax_rate_percent and tax_rate_percent > 0
        else Decimal("0.00")
    )
    tax_amount = _quantize(explicit_tax + percentage_tax)
    total_amount = _quantize(subtotal + tax_amount)

    quotation.parts_cost = _quantize(parts_cost)
    quotation.labour_cost = _quantize(labour_cost)
    quotation.tax_amount = tax_amount
    quotation.other_charges = _quantize(other_charges)
    quotation.total_amount = total_amount
    quotation.save(
        update_fields=[
            "parts_cost",
            "labour_cost",
            "tax_amount",
            "other_charges",
            "total_amount",
            "updated_at",
        ]
    )

    previous_status = repair.status
    repair.status = RepairStatus.CUSTOMER_APPROVAL_PENDING
    repair.save(update_fields=["status", "is_quotation_approved", "updated_at"])

    if previous_status != RepairStatus.QUOTATION_SENT:
        RepairStatusHistory.objects.create(
            repair_request=repair,
            from_status=previous_status,
            to_status=RepairStatus.QUOTATION_SENT,
            changed_by=actor,
            note=f"Quotation v{next_version} issued (Total: {total_amount}).",
        )
    RepairStatusHistory.objects.create(
        repair_request=repair,
        from_status=RepairStatus.QUOTATION_SENT,
        to_status=RepairStatus.CUSTOMER_APPROVAL_PENDING,
        changed_by=actor,
        note=f"Awaiting customer approval for quotation v{next_version}.",
    )

    create_notification(
        user=repair.customer,
        repair_request=repair,
        event_type="QUOTATION_AVAILABLE",
        title=f"Quotation v{next_version} Ready ({repair.reference_code})",
        message=f"A repair quotation of ₹{total_amount} is ready for your approval.",
        idempotency_key=f"quotation:{quotation.id}:available",
    )

    logger.info(
        "Created quotation v%s for repair=%s total=%s",
        next_version,
        repair.reference_code,
        total_amount,
    )
    return quotation


@transaction.atomic
def respond_to_quotation(*, quotation_id, customer_user, action: str, note: str = "") -> Quotation:
    """Customer approves, rejects, or requests clarification on an active quotation."""
    quotation = (
        Quotation.objects.select_for_update()
        .select_related("repair_request", "repair_request__assigned_technician")
        .get(pk=quotation_id)
    )
    repair = RepairRequest.objects.select_for_update().get(pk=quotation.repair_request_id)

    if repair.customer_id != customer_user.id:
        raise PermissionDenied("Only the owning customer can respond to this quotation.")

    if quotation.status not in (
        Quotation.QuotationStatus.PENDING_APPROVAL,
        Quotation.QuotationStatus.CLARIFICATION_REQUESTED,
    ):
        raise BusinessRuleViolation(
            f"Quotation in '{quotation.status}' state cannot be modified."
        )

    if quotation.valid_until and quotation.valid_until < timezone.localdate():
        raise BusinessRuleViolation("This quotation has expired. Please request a revised quotation.")

    quotation.customer_note = note.strip()
    quotation.responded_at = timezone.now()

    if action == "APPROVE":
        quotation.status = Quotation.QuotationStatus.APPROVED
        quotation.save(update_fields=["status", "customer_note", "responded_at", "updated_at"])
        repair.is_quotation_approved = True
        repair.save(update_fields=["is_quotation_approved", "updated_at"])

        RepairStatusHistory.objects.create(
            repair_request=repair,
            from_status=repair.status,
            to_status=repair.status,
            changed_by=customer_user,
            note=f"Customer approved quotation v{quotation.version}.",
        )
        if repair.assigned_technician:
            create_notification(
                user=repair.assigned_technician,
                repair_request=repair,
                event_type="QUOTATION_APPROVED",
                title=f"Quotation Approved ({repair.reference_code})",
                message=f"Customer approved quotation v{quotation.version}. You may begin repair work.",
                idempotency_key=f"quotation:{quotation.id}:approved",
            )
    elif action == "REJECT":
        if not note.strip():
            raise ValidationError({"note": "Please provide a reason for rejecting the quotation."})
        quotation.status = Quotation.QuotationStatus.REJECTED
        quotation.save(update_fields=["status", "customer_note", "responded_at", "updated_at"])
        repair.is_quotation_approved = False
        repair.save(update_fields=["is_quotation_approved", "updated_at"])

        RepairStatusHistory.objects.create(
            repair_request=repair,
            from_status=repair.status,
            to_status=repair.status,
            changed_by=customer_user,
            note=f"Customer rejected quotation v{quotation.version}: {note.strip()}",
        )
        if repair.assigned_technician:
            create_notification(
                user=repair.assigned_technician,
                repair_request=repair,
                event_type="QUOTATION_REJECTED",
                title=f"Quotation Rejected ({repair.reference_code})",
                message=f"Customer rejected quotation v{quotation.version}: {note.strip()}",
                idempotency_key=f"quotation:{quotation.id}:rejected",
            )
    elif action == "CLARIFY":
        if not note.strip():
            raise ValidationError({"note": "Please enter your clarification question."})
        quotation.status = Quotation.QuotationStatus.CLARIFICATION_REQUESTED
        quotation.save(update_fields=["status", "customer_note", "responded_at", "updated_at"])
        RepairStatusHistory.objects.create(
            repair_request=repair,
            from_status=repair.status,
            to_status=repair.status,
            changed_by=customer_user,
            note=f"Customer requested clarification on quotation v{quotation.version}: {note.strip()}",
        )
        if repair.assigned_technician:
            create_notification(
                user=repair.assigned_technician,
                repair_request=repair,
                event_type="QUOTATION_CLARIFICATION",
                title=f"Clarification Requested ({repair.reference_code})",
                message=f"Customer asked: {note.strip()}",
                idempotency_key=f"quotation:{quotation.id}:clarify:{int(quotation.responded_at.timestamp())}",
            )
    else:
        raise ValidationError({"action": "Unsupported quotation action."})

    return quotation
