"""Pluggable Email, WhatsApp (Meta Cloud API / Twilio), and SMS channel delivery adapters."""

import logging
import re
import secrets

import requests
from django.conf import settings

logger = logging.getLogger("fixora.notifications.channels")


def _to_e164(phone: str) -> str:
    """Normalize 10-digit Indian numbers to +91... and ensure E.164 format for gateways."""
    cleaned = re.sub(r"[^\d+]", "", (phone or "").strip())
    if cleaned.startswith("+"):
        return cleaned
    if len(cleaned) == 10 and cleaned[0] in "6789":
        return f"+91{cleaned}"
    return f"+{cleaned}" if cleaned else ""


def _send_twilio_message(*, to_number: str, from_number: str, body: str) -> tuple[str, str]:
    sid = getattr(settings, "TWILIO_ACCOUNT_SID", "")
    token = getattr(settings, "TWILIO_AUTH_TOKEN", "")
    url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
    resp = requests.post(
        url,
        data={"To": to_number, "From": from_number, "Body": body},
        auth=(sid, token),
        timeout=10,
    )
    resp.raise_for_status()
    return "twilio", resp.json().get("sid", "")


def _send_meta_whatsapp(*, phone: str, body: str) -> tuple[str, str]:
    token = getattr(settings, "WHATSAPP_CLOUD_TOKEN", "")
    phone_number_id = getattr(settings, "WHATSAPP_PHONE_NUMBER_ID", "")
    url = f"https://graph.facebook.com/v21.0/{phone_number_id}/messages"
    to_digits = _to_e164(phone).lstrip("+")
    resp = requests.post(
        url,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        json={
            "messaging_product": "whatsapp",
            "to": to_digits,
            "type": "text",
            "text": {"body": body},
        },
        timeout=10,
    )
    resp.raise_for_status()
    messages = resp.json().get("messages") or [{}]
    return "meta-whatsapp-cloud", messages[0].get("id", "")


def dispatch_sms(*, phone: str, body: str) -> tuple[str, str]:
    """Send SMS via configured provider (Twilio) or sandbox fallback."""
    e164 = _to_e164(phone)
    sid = getattr(settings, "TWILIO_ACCOUNT_SID", "")
    token = getattr(settings, "TWILIO_AUTH_TOKEN", "")
    sms_from = getattr(settings, "TWILIO_SMS_FROM", "")
    if sid and token and sms_from:
        return _send_twilio_message(to_number=e164, from_number=sms_from, body=body)

    if getattr(settings, "MESSAGING_SANDBOX_MODE", True):
        msg_id = f"sms_sandbox_{secrets.token_hex(6)}"
        logger.info("Sandbox SMS dispatched to=%s id=%s", e164, msg_id)
        return "fixora-sms-sandbox", msg_id

    raise RuntimeError("SMS provider credentials are not configured.")


def dispatch_whatsapp(*, phone: str, body: str) -> tuple[str, str]:
    """Send WhatsApp message via Meta Cloud API, Twilio, or sandbox fallback."""
    e164 = _to_e164(phone)
    meta_token = getattr(settings, "WHATSAPP_CLOUD_TOKEN", "")
    meta_phone_id = getattr(settings, "WHATSAPP_PHONE_NUMBER_ID", "")
    if meta_token and meta_phone_id:
        return _send_meta_whatsapp(phone=e164, body=body)

    sid = getattr(settings, "TWILIO_ACCOUNT_SID", "")
    token = getattr(settings, "TWILIO_AUTH_TOKEN", "")
    wa_from = getattr(settings, "TWILIO_WHATSAPP_FROM", "")
    if sid and token and wa_from:
        to_wa = e164 if e164.startswith("whatsapp:") else f"whatsapp:{e164}"
        from_wa = wa_from if wa_from.startswith("whatsapp:") else f"whatsapp:{wa_from}"
        return _send_twilio_message(to_number=to_wa, from_number=from_wa, body=body)

    if getattr(settings, "MESSAGING_SANDBOX_MODE", True):
        msg_id = f"wa_sandbox_{secrets.token_hex(6)}"
        logger.info("Sandbox WhatsApp dispatched to=%s id=%s", e164, msg_id)
        return "fixora-whatsapp-sandbox", msg_id

    raise RuntimeError("WhatsApp provider credentials are not configured.")
