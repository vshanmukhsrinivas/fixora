"""Transactional business operations for repair bookings and status transitions."""

import calendar
import datetime
import logging
import secrets

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.customers.models import Address
from apps.devices.models import (
    Brand,
    CustomerDevice,
    DeviceCategory,
    DeviceModel,
    ServiceArea,
    SuggestedIssue,
    TimeSlot,
)
from apps.devices.validators import enforce_brand_model_consistency
from common.exceptions import BusinessRuleViolation
from common.validators import validate_phone_number, validate_uploaded_image

from .models import (
    NotificationChannel,
    RepairImage,
    RepairIssue,
    RepairRequest,
    RepairStatusHistory,
    ServiceType,
)
from .state_machine import RepairStatus, validate_transition

logger = logging.getLogger("fixora.repairs")


def generate_repair_reference() -> str:
    year = timezone.now().year
    for _ in range(10):
        suffix = secrets.token_hex(3).upper()
        ref = f"FXR-{year}-{suffix}"
        if not RepairRequest.objects.filter(reference_code=ref).exists():
            return ref
    return f"FXR-{year}-{secrets.token_hex(5).upper()}"


def _add_months(source_date: datetime.date, months: int) -> datetime.date:
    month = source_date.month - 1 + months
    year = source_date.year + month // 12
    month = month % 12 + 1
    day = min(source_date.day, calendar.monthrange(year, month)[1])
    return datetime.date(year, month, day)


@transaction.atomic
def create_repair_request(*, customer, validated_data: dict) -> RepairRequest:
    """Validate device, coverage, time slot, and create RepairRequest + initial history."""
    category: DeviceCategory = validated_data["category"]
    if not category.is_active:
        raise ValidationError({"category": "Selected device category is currently unavailable."})

    service_type: str = validated_data["service_type"]
    if service_type == ServiceType.ON_SITE and not category.supports_onsite:
        raise ValidationError({"service_type": f"On-site repair is not supported for {category.name}."})

    today = timezone.localdate()
    max_booking_date = _add_months(today, 2)
    scheduled_date: datetime.date = validated_data["scheduled_date"]
    if scheduled_date < today:
        raise ValidationError({"scheduled_date": "Scheduled date cannot be in the past."})
    if scheduled_date > max_booking_date:
        raise ValidationError(
            {
                "scheduled_date": (
                    f"Appointments can only be booked up to 2 months in advance (through {max_booking_date})."
                )
            }
        )

    time_slot: TimeSlot = validated_data["time_slot"]
    if not time_slot.is_active:
        raise ValidationError({"time_slot": "Selected time slot is unavailable."})

    # Enforce daily slot capacity
    existing_count = RepairRequest.objects.filter(
        scheduled_date=scheduled_date,
        time_slot=time_slot,
    ).exclude(status__in=[RepairStatus.CANCELLED, RepairStatus.REJECTED]).count()
    if existing_count >= time_slot.max_bookings_per_day:
        raise ValidationError({"time_slot": "Selected time slot is fully booked for this date."})

    address: Address | None = validated_data.get("pickup_address")
    address_snapshot: dict = {}
    if service_type in (ServiceType.DOORSTEP_PICKUP, ServiceType.ON_SITE):
        if not address:
            raise ValidationError({"pickup_address": "A pickup or service address is required for this service type."})
        if address.customer_id != customer.id:
            raise PermissionDenied("You cannot use another customer's address.")

        area = ServiceArea.objects.filter(postal_code=address.postal_code, is_active=True).first()
        if not area:
            raise ValidationError(
                {"pickup_address": f"Service is not currently available for postal code {address.postal_code}."}
            )
        if service_type == ServiceType.DOORSTEP_PICKUP and not area.is_doorstep_supported:
            raise ValidationError({"pickup_address": "Doorstep pickup is not supported in this postal code."})
        if service_type == ServiceType.ON_SITE and not area.is_onsite_supported:
            raise ValidationError({"pickup_address": "On-site repair is not supported in this postal code."})

        address_snapshot = {
            "label": address.label,
            "recipient_name": address.recipient_name,
            "phone": address.phone,
            "line1": address.line1,
            "line2": address.line2,
            "landmark": address.landmark,
            "city": address.city,
            "state": address.state,
            "postal_code": address.postal_code,
        }

    brand: Brand | None = validated_data.get("brand")
    device_model: DeviceModel | None = validated_data.get("device_model")
    brand_name = validated_data.get("brand_name") or (brand.name if brand else "")
    model_name = validated_data.get("model_name") or (device_model.name if device_model else "")
    if not brand_name or not model_name:
        raise ValidationError({"brand_name": "Device brand and model are required."})

    enforce_brand_model_consistency(
        category=category,
        brand=brand,
        brand_name=brand_name,
        model_name=model_name,
        device_model=device_model,
    )

    device = CustomerDevice.objects.create(
        customer=customer,
        category=category,
        brand=brand,
        device_model=device_model,
        brand_name=brand_name.strip(),
        model_name=model_name.strip(),
        is_model_verified=bool(device_model),
        approximate_age=validated_data.get("approximate_age", ""),
        warranty_status=validated_data.get("warranty_status", CustomerDevice.WarrantyStatus.UNKNOWN),
        serial_number=validated_data.get("serial_number", ""),
    )

    raw_email = validated_data.get("contact_email")
    # If contact_email was omitted (None), default to user's account email; if explicitly "", user chose no email
    resolved_email = customer.email if raw_email is None else raw_email.strip()

    resolved_phone = validate_phone_number(
        validated_data.get("contact_phone") or customer.phone,
        required=not bool(resolved_email),
    )
    resolved_name = (validated_data.get("contact_name") or customer.full_name).strip()
    if len(resolved_name) < 2:
        raise ValidationError({"contact_name": "Contact name must be at least 2 characters."})

    notification_channel = validated_data.get("notification_channel", NotificationChannel.AUTO)
    if not resolved_email and notification_channel == NotificationChannel.EMAIL_ONLY:
        notification_channel = NotificationChannel.WHATSAPP_SMS

    repair = RepairRequest.objects.create(
        reference_code=generate_repair_reference(),
        customer=customer,
        device=device,
        service_type=service_type,
        pickup_address=address,
        address_snapshot=address_snapshot,
        contact_name=resolved_name,
        contact_phone=resolved_phone,
        contact_email=resolved_email,
        notification_channel=notification_channel,
        scheduled_date=scheduled_date,
        time_slot=time_slot,
        issue_description=validated_data["issue_description"].strip(),
        status=RepairStatus.REQUEST_SUBMITTED,
    )

    suggested_issue_ids = validated_data.get("suggested_issue_ids", [])
    for issue_id in suggested_issue_ids:
        si = SuggestedIssue.objects.filter(id=issue_id, category=category).first()
        if si:
            RepairIssue.objects.create(
                repair_request=repair,
                suggested_issue=si,
                title=si.title,
                notes=si.description,
            )

    for custom_title in validated_data.get("custom_issues", []):
        if str(custom_title).strip():
            RepairIssue.objects.create(
                repair_request=repair,
                title=str(custom_title).strip()[:160],
            )

    RepairStatusHistory.objects.create(
        repair_request=repair,
        from_status="",
        to_status=RepairStatus.REQUEST_SUBMITTED,
        changed_by=customer,
        note="Repair request submitted by customer.",
    )

    # Notify customer via multi-channel idempotent notification service (Email + WhatsApp/SMS + Dashboard)
    from apps.notifications.services import create_notification

    location_note = (
        f"Pickup at {address_snapshot.get('city', '')} ({address_snapshot.get('postal_code', '')})"
        if address_snapshot
        else "Walk-in at Fixora Repair Centre"
    )
    create_notification(
        user=customer,
        repair_request=repair,
        event_type="REQUEST_SUBMITTED",
        title=f"Appointment Confirmed: {repair.reference_code}",
        message=(
            f"Your {repair.service_type.replace('_', ' ').title()} appointment for "
            f"{device.brand_name} {device.model_name} is confirmed for {scheduled_date} "
            f"({time_slot.label}). {location_note}."
        ),
        idempotency_key=f"repair:{repair.id}:submitted",
    )

    # Automatically assign a monitoring Supervisor and nearest available Technician
    from apps.assignments.services import auto_assign_nearest_technician, auto_assign_supervisor

    auto_assign_supervisor(repair)
    auto_assign_nearest_technician(repair, actor=customer)
    repair.refresh_from_db()

    logger.info("Created repair_id=%s ref=%s customer_id=%s", repair.id, repair.reference_code, customer.id)
    return repair


@transaction.atomic
def attach_repair_images(*, repair: RepairRequest, user, files: list, caption: str = "") -> list[RepairImage]:
    """Validate and store multiple images on a repair request."""
    if repair.customer_id != user.id and user.role != "ADMIN":
        raise PermissionDenied("Only the owning customer or administrator can upload booking images.")

    max_images = getattr(settings, "MAX_REPAIR_IMAGES", 6)
    current_count = repair.images.count()
    if current_count + len(files) > max_images:
        raise ValidationError({"images": f"A repair request can have at most {max_images} images."})

    created = []
    for f in files:
        validate_uploaded_image(f)
        img = RepairImage.objects.create(
            repair_request=repair,
            uploaded_by=user,
            image=f,
            caption=caption,
            file_size=f.size,
            content_type=getattr(f, "content_type", ""),
        )
        created.append(img)
    return created


@transaction.atomic
def transition_repair_status(
    *,
    repair_id,
    actor,
    target_status: str,
    note: str = "",
) -> RepairRequest:
    """
    Transition a repair request safely using row-level locking (select_for_update),
    FSM validation, role checks, quotation approval enforcement, and audit history.
    """
    repair = (
        RepairRequest.objects.select_for_update()
        .select_related("customer", "assigned_technician", "device")
        .get(pk=repair_id)
    )

    # Authorization checks per role
    if actor.role == "CUSTOMER":
        if repair.customer_id != actor.id:
            raise PermissionDenied("You cannot modify another customer's repair request.")
        if target_status != RepairStatus.CANCELLED:
            raise PermissionDenied("Customers may only cancel a repair request before work begins.")
    elif actor.role == "TECHNICIAN":
        if repair.assigned_technician_id != actor.id:
            raise PermissionDenied("You can only update repairs assigned to you.")
        if target_status in (RepairStatus.TECHNICIAN_ASSIGNED, RepairStatus.REJECTED):
            raise PermissionDenied("Technicians cannot perform this transition directly.")
    elif actor.role == "SUPERVISOR":
        if repair.assigned_supervisor_id not in (actor.id, None):
            raise PermissionDenied("You can only update repairs under your supervision.")
    elif actor.role != "ADMIN" and not actor.is_superuser:
        raise PermissionDenied("Unauthorized role for status transition.")

    validate_transition(repair.status, target_status)

    # Critical business invariant: repair work cannot begin without an approved quotation
    if target_status == RepairStatus.REPAIR_IN_PROGRESS and not (
        repair.is_quotation_approved and repair.has_approved_active_quotation()
    ):
        raise BusinessRuleViolation(
            "Repair work cannot begin until the customer has approved the active quotation."
        )

    previous_status = repair.status
    repair.status = target_status
    repair.save(update_fields=["status", "updated_at"])

    RepairStatusHistory.objects.create(
        repair_request=repair,
        from_status=previous_status,
        to_status=target_status,
        changed_by=actor,
        note=note.strip(),
    )

    # Dispatch lifecycle notifications idempotently
    from apps.notifications.services import notify_for_status_transition

    notify_for_status_transition(repair=repair, new_status=target_status, note=note)

    logger.info(
        "Repair %s transitioned %s -> %s by actor=%s",
        repair.reference_code,
        previous_status,
        target_status,
        actor.id,
    )
    return repair
