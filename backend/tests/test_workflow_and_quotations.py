"""End-to-end repair lifecycle, quotation versioning, and approval enforcement tests."""

import pytest

from apps.notifications.models import Notification
from apps.notifications.services import create_notification


@pytest.mark.django_db
def test_end_to_end_repair_lifecycle_and_quotation_approval_gate(
    api_client,
    customer_user,
    technician_user,
    admin_user,
    seed_catalog,
    customer_address,
    future_date,
):
    # 1. Customer submits repair
    api_client.force_authenticate(user=customer_user)
    booking = api_client.post(
        "/api/v1/repairs/",
        {
            "category": str(seed_catalog["category"].id),
            "brand_name": "Apple",
            "model_name": "iPhone 15",
            "issue_description": "Display flickers and touch fails",
            "service_type": "DOORSTEP_PICKUP",
            "pickup_address": str(customer_address.id),
            "scheduled_date": future_date,
            "time_slot": str(seed_catalog["time_slot"].id),
        },
        format="json",
    )
    assert booking.status_code == 201
    repair_id = booking.data["id"]

    # 2. Admin assigns technician
    api_client.force_authenticate(user=admin_user)
    assign_resp = api_client.post(
        f"/api/v1/assignments/repairs/{repair_id}/assign/",
        {"technician_id": str(technician_user.id), "note": "Priority pickup"},
        format="json",
    )
    assert assign_resp.status_code == 201
    assignment_id = assign_resp.data["id"]

    # 3. Technician accepts assignment, receives device, submits diagnosis
    api_client.force_authenticate(user=technician_user)
    assert (
        api_client.post(
            f"/api/v1/assignments/{assignment_id}/respond/",
            {"accept": True},
            format="json",
        ).status_code
        == 200
    )
    assert (
        api_client.post(
            f"/api/v1/repairs/{repair_id}/transition/",
            {"status": "DEVICE_RECEIVED", "note": "Checked in at Bengaluru hub"},
            format="json",
        ).status_code
        == 200
    )
    diag_resp = api_client.post(
        f"/api/v1/diagnosis/repairs/{repair_id}/",
        {
            "diagnosis_summary": "OLED panel flex cable damaged; touch IC healthy.",
            "identified_faults": ["Damaged OLED digitizer assembly"],
            "recommended_repair": "Replace genuine OLED display assembly",
            "estimated_completion_date": future_date,
        },
        format="json",
    )
    assert diag_resp.status_code == 200

    # 4. Technician creates quotation v1
    quote_v1_resp = api_client.post(
        f"/api/v1/quotations/repairs/{repair_id}/",
        {
            "items": [
                {"item_type": "PART", "description": "OLED Display Module", "quantity": 1, "unit_price": "5000.00"},
                {"item_type": "LABOUR", "description": "Display replacement labour", "quantity": 1, "unit_price": "1000.00"},
            ],
            "tax_rate_percent": "18.00",
        },
        format="json",
    )
    assert quote_v1_resp.status_code == 201
    assert quote_v1_resp.data["version"] == 1
    assert quote_v1_resp.data["total_amount"] == "7080.00"
    quote_v1_id = quote_v1_resp.data["id"]

    # 5. Critical Rule: Cannot start repair before customer approves quotation
    blocked_start = api_client.post(
        f"/api/v1/repairs/{repair_id}/transition/",
        {"status": "REPAIR_IN_PROGRESS"},
        format="json",
    )
    assert blocked_start.status_code == 400
    assert blocked_start.data["error"]["code"] == "BUSINESS_RULE_VIOLATION"

    # 6. Customer rejects v1 requesting lower cost option
    api_client.force_authenticate(user=customer_user)
    reject_resp = api_client.post(
        f"/api/v1/quotations/{quote_v1_id}/reject/",
        {"note": "Please quote aftermarket grade-A screen instead"},
        format="json",
    )
    assert reject_resp.status_code == 200
    assert reject_resp.data["status"] == "REJECTED"

    # 7. Technician issues revised quotation v2 -> v1 becomes SUPERSEDED
    api_client.force_authenticate(user=technician_user)
    quote_v2_resp = api_client.post(
        f"/api/v1/quotations/repairs/{repair_id}/",
        {
            "items": [
                {"item_type": "PART", "description": "Grade-A OLED Panel", "quantity": 1, "unit_price": "3500.00"},
                {"item_type": "LABOUR", "description": "Display replacement labour", "quantity": 1, "unit_price": "800.00"},
            ],
            "tax_rate_percent": "18.00",
        },
        format="json",
    )
    assert quote_v2_resp.status_code == 201
    assert quote_v2_resp.data["version"] == 2
    assert quote_v2_resp.data["total_amount"] == "5074.00"
    quote_v2_id = quote_v2_resp.data["id"]

    # Confirm v1 is preserved as SUPERSEDED
    versions_resp = api_client.get(f"/api/v1/quotations/repairs/{repair_id}/")
    assert len(versions_resp.data) == 2
    assert versions_resp.data[1]["status"] == "SUPERSEDED"

    # 8. Customer approves v2
    api_client.force_authenticate(user=customer_user)
    approve_resp = api_client.post(f"/api/v1/quotations/{quote_v2_id}/approve/", {}, format="json")
    assert approve_resp.status_code == 200
    assert approve_resp.data["status"] == "APPROVED"

    # 9. Technician can now move through repair -> QC -> completed -> delivered -> closed
    api_client.force_authenticate(user=technician_user)
    for target in ("REPAIR_IN_PROGRESS", "QUALITY_CHECK", "REPAIR_COMPLETED", "READY_FOR_DELIVERY", "DELIVERED", "CLOSED"):
        step = api_client.post(
            f"/api/v1/repairs/{repair_id}/transition/",
            {"status": target, "note": f"Moving to {target}"},
            format="json",
        )
        assert step.status_code == 200
        assert step.data["status"] == target

    # 10. Tracking timeline contains full timestamped audit trail
    api_client.force_authenticate(user=customer_user)
    track = api_client.get(f"/api/v1/tracking/repairs/{repair_id}/")
    assert track.status_code == 200
    assert track.data["current_status"] == "CLOSED"
    assert len(track.data["history"]) >= 9


@pytest.mark.django_db
def test_notification_idempotency_prevents_duplicates(customer_user):
    n1 = create_notification(
        user=customer_user,
        event_type="TEST_EVENT",
        title="Hello",
        message="First",
        idempotency_key="unique:retry:key:1",
    )
    n2 = create_notification(
        user=customer_user,
        event_type="TEST_EVENT",
        title="Hello",
        message="Duplicate retry",
        idempotency_key="unique:retry:key:1",
    )
    assert n1.id == n2.id
    assert Notification.objects.filter(idempotency_key="unique:retry:key:1").count() == 1
