"""Tests for category-filtered brands, adaptive diagnostic triage, and condition-based cost estimation."""

from decimal import Decimal

import pytest
from django.core.management import call_command

from apps.devices.models import Brand, DeviceCategory, DeviceModel, SuggestedIssue


@pytest.mark.django_db
def test_brands_filtered_by_category_and_adaptive_triage_plus_estimator(api_client):
    call_command("seed_fixora")

    phone_cat = DeviceCategory.objects.get(slug="smartphone")
    oven_cat = DeviceCategory.objects.get(slug="microwave-oven")

    # Brands for Microwave / Oven should NOT include Dell or Apple
    oven_brands_resp = api_client.get(f"/api/v1/devices/brands/?category={oven_cat.id}")
    assert oven_brands_resp.status_code == 200
    oven_brand_names = {b["name"] for b in oven_brands_resp.data}
    assert "LG" in oven_brand_names
    assert "IFB" in oven_brand_names
    assert "Dell" not in oven_brand_names
    assert "Apple" not in oven_brand_names

    # Adaptive Triage for Smartphone ("Other"): narrows down in 2 minimal questions
    q1 = api_client.post(
        "/api/v1/devices/triage/",
        {"category_id": str(phone_cat.id), "answers": []},
        format="json",
    )
    assert q1.status_code == 200
    assert q1.data["status"] == "IN_PROGRESS"
    assert q1.data["question"]["id"] == "powers_on"

    q2 = api_client.post(
        "/api/v1/devices/triage/",
        {
            "category_id": str(phone_cat.id),
            "answers": [{"question_id": "powers_on", "answer": "yes"}],
        },
        format="json",
    )
    assert q2.status_code == 200
    assert q2.data["status"] == "IN_PROGRESS"
    assert q2.data["question"]["id"] == "display_issue"

    resolved = api_client.post(
        "/api/v1/devices/triage/",
        {
            "category_id": str(phone_cat.id),
            "answers": [
                {"question_id": "powers_on", "answer": "yes"},
                {"question_id": "display_issue", "answer": "yes"},
            ],
        },
        format="json",
    )
    assert resolved.status_code == 200
    assert resolved.data["status"] == "RESOLVED"
    assert "screen" in resolved.data["matched_issue"]["title"].lower()

    # Models for Apple Smartphone are returned ordered by launch_date descending (newest first)
    apple = Brand.objects.get(slug="apple")
    models_resp = api_client.get(f"/api/v1/devices/models/?category={phone_cat.id}&brand={apple.id}")
    assert models_resp.status_code == 200
    launch_dates = [m["launch_date"] for m in models_resp.data if m["launch_date"]]
    assert launch_dates == sorted(launch_dates, reverse=True)

    # Dynamic Condition-Based Estimate changes with model tier & device condition
    pro_model = DeviceModel.objects.get(category=phone_cat, brand=apple, name="iPhone 15 Pro")
    screen_issue = SuggestedIssue.objects.get(category=phone_cat, symptom_code="DISPLAY")

    mild_est = api_client.post(
        "/api/v1/devices/estimate/",
        {
            "category_id": str(phone_cat.id),
            "device_model_id": str(pro_model.id),
            "issue_id": str(screen_issue.id),
            "condition": {
                "powers_on": True,
                "physical_damage": "NONE",
                "liquid_exposure": False,
                "severity": "LOW",
                "age_years": 1,
            },
        },
        format="json",
    )
    severe_est = api_client.post(
        "/api/v1/devices/estimate/",
        {
            "category_id": str(phone_cat.id),
            "device_model_id": str(pro_model.id),
            "issue_id": str(screen_issue.id),
            "condition": {
                "powers_on": False,
                "physical_damage": "SEVERE",
                "liquid_exposure": True,
                "severity": "HIGH",
                "age_years": 4,
            },
        },
        format="json",
    )
    assert mild_est.status_code == 200
    assert severe_est.status_code == 200
    assert Decimal(severe_est.data["estimated_min"]) > Decimal(mild_est.data["estimated_max"])
    assert len(severe_est.data["factors_applied"]) >= 4


@pytest.mark.django_db
def test_cross_brand_model_validation_and_unverified_custom_model(
    api_client,
    customer_user,
    customer_address,
    future_date,
):
    call_command("seed_fixora")
    phone_cat = DeviceCategory.objects.get(slug="smartphone")
    apple = Brand.objects.get(slug="apple")
    samsung = Brand.objects.get(slug="samsung")
    from apps.devices.models import TimeSlot

    slot = TimeSlot.objects.first()

    # 1. Validate-model endpoint detects Apple + Galaxy S24 conflict and points to Samsung
    conflict = api_client.post(
        "/api/v1/devices/validate-model/",
        {
            "category_id": str(phone_cat.id),
            "brand_id": str(apple.id),
            "model_name": "Galaxy S24",
        },
        format="json",
    )
    assert conflict.status_code == 200
    assert conflict.data["valid"] is False
    assert conflict.data["detected_brand"]["id"] == str(samsung.id)
    assert conflict.data["detected_brand"]["name"] == "Samsung"

    # 2. Validate-model rejects gibberish
    gibberish = api_client.post(
        "/api/v1/devices/validate-model/",
        {
            "category_id": str(phone_cat.id),
            "brand_id": str(apple.id),
            "model_name": "aaaa",
        },
        format="json",
    )
    assert gibberish.status_code == 200
    assert gibberish.data["valid"] is False

    # 3. Validate-model returns fuzzy suggestion for typoed catalog model
    fuzzy = api_client.post(
        "/api/v1/devices/validate-model/",
        {
            "category_id": str(phone_cat.id),
            "brand_id": str(apple.id),
            "model_name": "iphone15",
        },
        format="json",
    )
    assert fuzzy.status_code == 200
    assert fuzzy.data["valid"] is True
    assert any("iPhone 15" in s["name"] for s in fuzzy.data["suggestions"])

    # 4. Booking API strictly blocks Apple + Galaxy S24 even if UI is bypassed
    api_client.force_authenticate(user=customer_user)
    bad_booking = api_client.post(
        "/api/v1/repairs/",
        {
            "category": str(phone_cat.id),
            "brand": str(apple.id),
            "brand_name": "Apple",
            "model_name": "Galaxy S24",
            "issue_description": "Cracked display",
            "service_type": "DOORSTEP_PICKUP",
            "pickup_address": str(customer_address.id),
            "scheduled_date": future_date,
            "time_slot": str(slot.id),
        },
        format="json",
    )
    assert bad_booking.status_code == 400

    # 5. Legitimate unlisted Apple model succeeds and is flagged is_model_verified=False
    good_custom = api_client.post(
        "/api/v1/repairs/",
        {
            "category": str(phone_cat.id),
            "brand": str(apple.id),
            "brand_name": "Apple",
            "model_name": "iPhone 6s Plus",
            "issue_description": "Battery needs replacement",
            "service_type": "DOORSTEP_PICKUP",
            "pickup_address": str(customer_address.id),
            "scheduled_date": future_date,
            "time_slot": str(slot.id),
        },
        format="json",
    )
    assert good_custom.status_code == 201
    assert good_custom.data["device"]["is_model_verified"] is False
    assert DeviceModel.objects.filter(name="iPhone 6s Plus").exists() is False
