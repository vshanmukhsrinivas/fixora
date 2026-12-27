"""Idempotent multi-channel notification creation and lifecycle event dispatch."""

import logging

from django.db import IntegrityError, transaction

from apps.repairs.state_machine import RepairStatus

from .models import Notification, NotificationDelivery
from .tasks import send_notification_email_task, send_notification_messaging_task

logger = logging.getLogger("fixora.notifications")

EXTERNAL_ALERT_EVENTS = {
    "REQUEST_SUBMITTED",
    "TECHNICIAN_ASSIGNED",
    "DEVICE_RECEIVED",
    "DIAGNOSIS_COMPLETED",
    "QUOTATION_AVAILABLE",
    "QUOTATION_APPROVED",
    "QUOTATION_REJECTED",
    "REPAIR_STARTED",
    "SPARE_PARTS_DELAY",
    "REPAIR_COMPLETED",
    "READY_FOR_DELIVERY",
    "DELIVERED",
    "PAYMENT_RECEIVED",
    "PAYMENT_REFUNDED",
}


def _resolve_contact_targets(user, repair_request):
    """Determine contact email, contact phone, and preferred channel for a repair or user."""
    if repair_request is not None:
        email = (repair_request.contact_email or "").strip()
        phone = (repair_request.contact_phone or user.phone or "").strip()
        channel_pref = getattr(repair_request, "notification_channel", "AUTO")
        return email, phone, channel_pref
    return (user.email or "").strip(), (user.phone or "").strip(), "AUTO"


def create_notification(
    *,
    user,
    event_type: str,
    title: str,
    message: str,
    repair_request=None,
    idempotency_key: str | None = None,
    send_email: bool = True,
) -> Notification:
    """
    Create an idempotent in-app dashboard notification and dispatch Email, WhatsApp,
    and SMS acknowledgements/progress alerts according to provided contact details.
    """
    if idempotency_key:
        existing = Notification.objects.filter(idempotency_key=idempotency_key).first()
        if existing:
            return existing

    try:
        with transaction.atomic():
            notif = Notification.objects.create(
                user=user,
                repair_request=repair_request,
                event_type=event_type,
                title=title,
                message=message,
                idempotency_key=idempotency_key,
            )
            # Always record dashboard delivery
            NotificationDelivery.objects.create(
                notification=notif,
                channel=NotificationDelivery.Channel.IN_APP,
                recipient=str(user.id),
                status=NotificationDelivery.DeliveryStatus.SENT,
                provider="fixora-dashboard",
                provider_message_id=str(notif.id),
                message_preview=title,
            )
    except IntegrityError:
        if idempotency_key:
            return Notification.objects.get(idempotency_key=idempotency_key)
        raise

    if not send_email or event_type not in EXTERNAL_ALERT_EVENTS:
        return notif

    target_email, target_phone, channel_pref = _resolve_contact_targets(user, repair_request)
    full_body = f"Hello {user.full_name},\n\n{message}\n\n— Fixora Support"

    should_send_email = bool(target_email) and channel_pref in ("AUTO", "EMAIL_ONLY", "ALL")
    # If user chose not to enter email, or chose WHATSAPP_SMS/ALL/AUTO with phone -> dispatch WhatsApp & SMS
    should_send_messaging = bool(target_phone) and (
        not target_email or channel_pref in ("AUTO", "WHATSAPP_SMS", "ALL")
    )

    if should_send_email:
        email_delivery = NotificationDelivery.objects.create(
            notification=notif,
            channel=NotificationDelivery.Channel.EMAIL,
            recipient=target_email,
            status=NotificationDelivery.DeliveryStatus.SENT,
            provider="queued",
            message_preview=f"[Fixora] {title}",
        )
        try:
            send_notification_email_task.delay(
                recipient_email=target_email,
                subject=f"[Fixora] {title}",
                body=full_body,
                delivery_id=str(email_delivery.id),
            )
        except Exception as exc:
            logger.warning("Failed to queue notification email: %s", str(exc))

    if should_send_messaging:
        short_msg = f"Fixora: {title}. {message}"
        for msg_channel in (NotificationDelivery.Channel.WHATSAPP, NotificationDelivery.Channel.SMS):
            msg_delivery = NotificationDelivery.objects.create(
                notification=notif,
                channel=msg_channel,
                recipient=target_phone,
                status=NotificationDelivery.DeliveryStatus.SENT,
                provider="queued",
                message_preview=short_msg[:240],
            )
            try:
                send_notification_messaging_task.delay(
                    channel=msg_channel,
                    recipient_phone=target_phone,
                    body=short_msg,
                    delivery_id=str(msg_delivery.id),
                )
            except Exception as exc:
                logger.warning("Failed to queue %s message: %s", msg_channel, str(exc))

    return notif


def notify_for_status_transition(*, repair, new_status: str, note: str = "") -> None:
    """Map repair status changes to multi-channel customer notifications."""
    mapping = {
        RepairStatus.DEVICE_RECEIVED: (
            "DEVICE_RECEIVED",
            f"Device Received ({repair.reference_code})",
            "Your device has arrived at our repair facility and is queued for inspection.",
        ),
        RepairStatus.REPAIR_IN_PROGRESS: (
            "REPAIR_STARTED",
            f"Repair Started ({repair.reference_code})",
            "Your technician has begun repairing your device.",
        ),
        RepairStatus.AWAITING_SPARE_PARTS: (
            "SPARE_PARTS_DELAY",
            f"Awaiting Spare Parts ({repair.reference_code})",
            f"Repair is paused briefly while sourcing replacement parts. {note}".strip(),
        ),
        RepairStatus.REPAIR_COMPLETED: (
            "REPAIR_COMPLETED",
            f"Repair Completed ({repair.reference_code})",
            "Your device repair and quality checks are complete!",
        ),
        RepairStatus.READY_FOR_DELIVERY: (
            "READY_FOR_DELIVERY",
            f"Ready for Delivery/Pickup ({repair.reference_code})",
            "Your repaired device is ready for delivery or walk-in collection.",
        ),
        RepairStatus.DELIVERED: (
            "DELIVERED",
            f"Device Delivered ({repair.reference_code})",
            "Your device has been delivered. Thank you for choosing Fixora!",
        ),
    }

    if new_status not in mapping:
        return

    event_type, title, message = mapping[new_status]
    history_count = repair.status_history.count()
    create_notification(
        user=repair.customer,
        repair_request=repair,
        event_type=event_type,
        title=title,
        message=message,
        idempotency_key=f"repair:{repair.id}:status:{new_status}:{history_count}",
    )
