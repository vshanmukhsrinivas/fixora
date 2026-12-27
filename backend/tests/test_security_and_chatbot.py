"""Tests for DoS/exploit hardening middleware, security headers, and Fixora RAG chatbot."""

import pytest

from apps.devices.models import DeviceCategory, SuggestedIssue
from apps.repairs.models import CustomerDevice, RepairRequest
from apps.repairs.state_machine import RepairStatus


@pytest.mark.django_db
def test_security_hardening_middleware_blocks_dos_payloads_and_sets_headers(api_client):
    health = api_client.get("/api/v1/health/")
    assert health.status_code == 200
    assert health["X-Content-Type-Options"] == "nosniff"
    assert health["X-Frame-Options"] == "DENY"
    assert health["Referrer-Policy"] == "strict-origin-when-cross-origin"

    # Malicious query probe rejected early with 400
    xss_probe = api_client.get("/api/v1/devices/categories/?q=<script>alert(1)</script>")
    assert xss_probe.status_code == 400

    # Oversized payload rejected before parsing with 413
    too_large = api_client.post(
        "/api/v1/chatbot/ask/",
        {"message": "Hello"},
        format="json",
        CONTENT_LENGTH=str(15 * 1024 * 1024),
    )
    assert too_large.status_code == 413


@pytest.mark.django_db
def test_rag_chatbot_answers_catalogue_pincodes_and_scoped_user_repairs(
    api_client,
    customer_user,
    other_customer,
    seed_catalog,
    future_date,
):
    # Anonymous user can ask about pincodes & estimates grounded in live DB
    anon_resp = api_client.post(
        "/api/v1/chatbot/ask/",
        {"message": "Which pincodes do you support for repairs?"},
        format="json",
    )
    assert anon_resp.status_code == 200
    assert "560001" in anon_resp.data["answer"]
    # Should stay concise and NOT leak internal validation rules when asking about pincodes
    assert "250 characters" not in anon_resp.data["answer"]
    assert "rate limit" not in anon_resp.data["answer"].lower()
    assert len(anon_resp.data["quick_actions"]) <= 2

    # Asking smartphone cost must return Smartphone estimates, never Tablet estimates
    tablet_cat = DeviceCategory.objects.create(name="Tablet", slug="tablet", display_order=3)
    SuggestedIssue.objects.create(
        category=tablet_cat,
        title="Tablet digitizer issue",
        symptom_code="TAB_DIGITIZER",
        estimated_starting_price="2499.00",
        is_active=True,
    )
    phone_cost_resp = api_client.post(
        "/api/v1/chatbot/ask/",
        {"message": "How much does smartphone repair cost?"},
        format="json",
    )
    assert phone_cost_resp.status_code == 200
    assert "Smartphone" in phone_cost_resp.data["answer"]
    assert "Tablet" not in phone_cost_resp.data["answer"]
    assert "\n•" in phone_cost_resp.data["answer"]

    # Off-topic math or sports queries must be rejected cleanly without random Fixora chunks or actions
    math_resp = api_client.post(
        "/api/v1/chatbot/ask/",
        {"message": "what is the value of 2+2"},
        format="json",
    )
    assert math_resp.status_code == 200
    assert "can only help with Fixora" in math_resp.data["answer"]
    assert math_resp.data["quick_actions"] == []

    sports_resp = api_client.post(
        "/api/v1/chatbot/ask/",
        {"message": "ind vs sl who won yesterday"},
        format="json",
    )
    assert sports_resp.status_code == 200
    assert "can only help with Fixora" in sports_resp.data["answer"]
    assert sports_resp.data["quick_actions"] == []

    # Greetings and standalone "fixora" must NOT trigger the brand meaning explanation
    for greeting in ("hi", "hi fixit", "hi fixora", "fixora"):
        hi_resp = api_client.post("/api/v1/chatbot/ask/", {"message": greeting}, format="json")
        assert hi_resp.status_code == 200
        assert "Welcome to Fixora" in hi_resp.data["answer"]
        assert "Aura" not in hi_resp.data["answer"]

    why_resp = api_client.post("/api/v1/chatbot/ask/", {"message": "what is the meaning of fixora"}, format="json")
    assert why_resp.status_code == 200
    assert "Fix" in why_resp.data["answer"] and "Aura" in why_resp.data["answer"]

    # Create one repair for other_customer and one for customer_user
    dev_other = CustomerDevice.objects.create(
        customer=other_customer,
        category=seed_catalog["category"],
        brand_name="Samsung",
        model_name="Galaxy S24",
    )
    RepairRequest.objects.create(
        reference_code="FXR-OTHER-9999",
        customer=other_customer,
        device=dev_other,
        scheduled_date=future_date,
        time_slot=seed_catalog["time_slot"],
        contact_name="Other",
        contact_phone="+919999999999",
        issue_description="Battery swelling",
        status=RepairStatus.DIAGNOSIS_IN_PROGRESS,
    )

    dev_mine = CustomerDevice.objects.create(
        customer=customer_user,
        category=seed_catalog["category"],
        brand_name="Apple",
        model_name="iPhone 15",
    )
    RepairRequest.objects.create(
        reference_code="FXR-MINE-1234",
        customer=customer_user,
        device=dev_mine,
        scheduled_date=future_date,
        time_slot=seed_catalog["time_slot"],
        contact_name="Customer One",
        contact_phone="+919876543210",
        issue_description="Cracked display",
        status=RepairStatus.REPAIR_IN_PROGRESS,
    )

    api_client.force_authenticate(user=customer_user)
    auth_resp = api_client.post(
        "/api/v1/chatbot/ask/",
        {"message": "What is my repair status right now?"},
        format="json",
    )
    assert auth_resp.status_code == 200
    assert "FXR-MINE-1234" in auth_resp.data["answer"]
    assert "FXR-OTHER-9999" not in auth_resp.data["answer"]
