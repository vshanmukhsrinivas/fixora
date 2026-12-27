"""Celery asynchronous tasks for Email, WhatsApp, and SMS notification delivery."""

import logging

from celery import shared_task
from django.conf import settings
from django.core.mail import send_mail

from .channels import dispatch_sms, dispatch_whatsapp
from .models import NotificationDelivery

logger = logging.getLogger("fixora.notifications")


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_notification_email_task(
    self,
    *,
    recipient_email: str,
    subject: str,
    body: str,
    delivery_id: str | None = None,
) -> None:
    try:
        send_mail(
            subject=subject,
            message=body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[recipient_email],
            fail_silently=False,
        )
        if delivery_id:
            NotificationDelivery.objects.filter(pk=delivery_id).update(
                status=NotificationDelivery.DeliveryStatus.SENT,
                provider="django-smtp" if getattr(settings, "EMAIL_MODE", "console") == "smtp" else "django-email",
            )
    except Exception as exc:
        logger.warning("Email send failed for %s: %s", recipient_email, str(exc))
        if delivery_id:
            NotificationDelivery.objects.filter(pk=delivery_id).update(
                status=NotificationDelivery.DeliveryStatus.FAILED,
                error_detail=str(exc),
            )
        raise self.retry(exc=exc) from exc


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_notification_messaging_task(
    self,
    *,
    channel: str,
    recipient_phone: str,
    body: str,
    delivery_id: str | None = None,
) -> None:
    try:
        if channel == NotificationDelivery.Channel.WHATSAPP:
            provider, msg_id = dispatch_whatsapp(phone=recipient_phone, body=body)
        else:
            provider, msg_id = dispatch_sms(phone=recipient_phone, body=body)
        if delivery_id:
            NotificationDelivery.objects.filter(pk=delivery_id).update(
                status=NotificationDelivery.DeliveryStatus.SENT,
                provider=provider,
                provider_message_id=msg_id,
            )
    except Exception as exc:
        logger.warning("%s send failed for %s: %s", channel, recipient_phone, str(exc))
        if delivery_id:
            NotificationDelivery.objects.filter(pk=delivery_id).update(
                status=NotificationDelivery.DeliveryStatus.FAILED,
                error_detail=str(exc),
            )
        raise self.retry(exc=exc) from exc
