"""Tests for Email/WhatsApp/SMS appointment & progress alerts, field validation, pincodes, and rate limiting."""

import pytest
from django.core import mail
from django.core.cache import cache
from django.test import override_settings

from apps.notifications.models import NotificationDelivery
from common.throttling import ContactRateThrottle


@pytest.mark.django_db
def test_appointment_confirmation_sends_email_and_whatsapp_sms(
    api_client,
    customer_user,
    seed_catalog,
    customer_address,
    future_date,
):
    mail.outbox.clear()
    api_client.force_authenticate(user=customer_user)

    resp = api_client.post(
        "/api/v1/repairs/",
        {
            "category": str(seed_catalog["category"].id),
            "brand": str(seed_catalog["brand"].id),
            "device_model": str(seed_catalog["model"].id),
            "issue_description": "Screen glass cracked",
            "service_type": "DOORSTEP_PICKUP",
            "pickup_address": str(customer_address.id),
            "contact_email": "booking-alert@fixora.test",
            "contact_phone": "+919876543210",
            "scheduled_date": future_date,
            "time_slot": str(seed_catalog["time_slot"].id),
        },
        format="json",
    )
    assert resp.status_code == 201
    repair_id = resp.data["id"]

    # Immediate confirmation email sent to contact_email
    assert len(mail.outbox) == 1
    assert "booking-alert@fixora.test" in mail.outbox[0].to
    assert "Appointment Confirmed" in mail.outbox[0].subject

    # Dashboard + Email + WhatsApp + SMS deliveries all recorded as SENT
    deliveries = NotificationDelivery.objects.filter(notification__repair_request_id=repair_id)
    channels = {d.channel: d.status for d in deliveries}
    assert channels["IN_APP"] == "SENT"
    assert channels["EMAIL"] == "SENT"
    assert channels["WHATSAPP"] == "SENT"
    assert channels["SMS"] == "SENT"


@pytest.mark.django_db
def test_booking_without_email_dispatches_whatsapp_sms_for_confirmation_and_progress(
    api_client,
    customer_user,
    technician_user,
    admin_user,
    seed_catalog,
    customer_address,
    future_date,
):
    mail.outbox.clear()
    api_client.force_authenticate(user=customer_user)

    # User explicitly omits contact_email ("")
    resp = api_client.post(
        "/api/v1/repairs/",
        {
            "category": str(seed_catalog["category"].id),
            "brand": str(seed_catalog["brand"].id),
            "device_model": str(seed_catalog["model"].id),
            "issue_description": "Battery drains rapidly",
            "service_type": "DOORSTEP_PICKUP",
            "pickup_address": str(customer_address.id),
            "contact_email": "",
            "contact_phone": "+919876501234",
            "scheduled_date": future_date,
            "time_slot": str(seed_catalog["time_slot"].id),
        },
        format="json",
    )
    assert resp.status_code == 201
    repair_id = resp.data["id"]

    # No email sent since user opted out of email; WhatsApp, SMS & Dashboard sent immediately
    assert len(mail.outbox) == 0
    initial_deliveries = NotificationDelivery.objects.filter(notification__repair_request_id=repair_id)
    initial_channels = {d.channel for d in initial_deliveries}
    assert initial_channels == {"IN_APP", "WHATSAPP", "SMS"}

    # Progress update (Admin assigns tech -> Tech receives device) also dispatches WhatsApp, SMS & Dashboard
    api_client.force_authenticate(user=admin_user)
    api_client.post(
        f"/api/v1/assignments/repairs/{repair_id}/assign/",
        {"technician_id": str(technician_user.id)},
        format="json",
    )
    api_client.force_authenticate(user=technician_user)
    assert (
        api_client.post(
            f"/api/v1/repairs/{repair_id}/transition/",
            {"status": "DEVICE_RECEIVED", "note": "Received at service hub"},
            format="json",
        ).status_code
        == 200
    )

    assert len(mail.outbox) == 0
    # Customer dashboard notifications endpoint shows all progress alerts + delivery logs
    api_client.force_authenticate(user=customer_user)
    notif_resp = api_client.get(f"/api/v1/notifications/?repair_request={repair_id}")
    assert notif_resp.status_code == 200
    assert notif_resp.data["count"] >= 3
    latest_deliveries = {d["channel"] for d in notif_resp.data["results"][0]["deliveries"]}
    assert latest_deliveries == {"IN_APP", "WHATSAPP", "SMS"}


@pytest.mark.django_db
def test_field_validation_pincode_coverage_and_rate_limiting(api_client, customer_user, seed_catalog):
    # Invalid 6-digit pincode rejected on coverage check
    bad_pin = api_client.get("/api/v1/devices/service-areas/check-coverage/?postal_code=12AB")
    assert bad_pin.status_code == 400

    # Unsupported valid 6-digit pincode returns covered=False AND all available_areas
    uncovered = api_client.get("/api/v1/devices/service-areas/check-coverage/?postal_code=999999")
    assert uncovered.status_code == 200
    assert uncovered.data["covered"] is False
    assert any(a["postal_code"] == "560001" for a in uncovered.data["available_areas"])

    # Invalid phone & pincode rejected on customer address creation
    api_client.force_authenticate(user=customer_user)
    bad_addr = api_client.post(
        "/api/v1/customers/addresses/",
        {
            "label": "Home",
            "recipient_name": "Customer One",
            "phone": "12345678901",
            "line1": "10 Main St",
            "city": "Bengaluru",
            "state": "Karnataka",
            "postal_code": "56A",
        },
        format="json",
    )
    assert bad_addr.status_code == 400

    # Address line1 exceeding 250 characters rejected
    long_addr = api_client.post(
        "/api/v1/customers/addresses/",
        {
            "label": "Home",
            "recipient_name": "Customer One",
            "phone": "9876543210",
            "line1": "A" * 251,
            "city": "Bengaluru",
            "state": "Karnataka",
            "postal_code": "560001",
        },
        format="json",
    )
    assert long_addr.status_code == 400

    # Device age > 10 years rejected on estimator
    bad_age = api_client.post(
        "/api/v1/devices/estimate/",
        {
            "category_id": str(seed_catalog["category"].id),
            "condition": {"age_years": 11},
        },
        format="json",
    )
    assert bad_age.status_code == 400

    # Booking date > 2 months in advance rejected
    from datetime import date, timedelta

    too_far_date = (date.today() + timedelta(days=75)).isoformat()
    far_booking = api_client.post(
        "/api/v1/repairs/",
        {
            "category": str(seed_catalog["category"].id),
            "brand": str(seed_catalog["brand"].id),
            "device_model": str(seed_catalog["model"].id),
            "issue_description": "Cracked screen",
            "service_type": "WALK_IN",
            "scheduled_date": too_far_date,
            "time_slot": str(seed_catalog["time_slot"].id),
        },
        format="json",
    )
    assert far_booking.status_code == 400

    # Rate limiting enforces 429 Too Many Requests when threshold exceeded
    api_client.force_authenticate(user=None)
    cache.clear()
    with override_settings(
        REST_FRAMEWORK={
            "DEFAULT_AUTHENTICATION_CLASSES": ("rest_framework_simplejwt.authentication.JWTAuthentication",),
            "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
            "DEFAULT_THROTTLE_RATES": {"anon": "100/minute", "user": "100/minute", "contact": "2/minute"},
        }
    ):
        # Reset cached rate on throttle class
        ContactRateThrottle.THROTTLE_RATES = {"contact": "2/minute"}
        payload = {
            "name": "Rate Tester",
            "email": "rate@fixora.test",
            "phone": "+919876543210",
            "subject": "Rate limit test",
            "message": "Testing rate limit enforcement on contact endpoint.",
        }
        assert api_client.post("/api/v1/feedback/contact/", payload, format="json").status_code == 201
        assert api_client.post("/api/v1/feedback/contact/", payload, format="json").status_code == 201
        throttled = api_client.post("/api/v1/feedback/contact/", payload, format="json")
        assert throttled.status_code == 429
    cache.clear()
