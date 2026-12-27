"""Tests for Google auth, required registration phone, nearest technician auto-assign,
technician accept calendar date, technician ratings, and supervisor escalations.
"""

from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts.models import UserRole
from apps.customers.models import Address
from apps.devices.models import ServiceArea
from apps.repairs.models import RepairRequest
from apps.repairs.state_machine import RepairStatus
from apps.technicians.models import TechnicianProfile


@pytest.mark.django_db
def test_registration_requires_phone_and_google_auth_works(api_client, admin_user):
    missing_phone = api_client.post(
        "/api/v1/auth/register/",
        {
            "email": "nophone@fixora.test",
            "full_name": "No Phone User",
            "password": "VeryStrongPassword@99",
        },
        format="json",
    )
    assert missing_phone.status_code == 400

    # Google sandbox login creates verified customer
    google_resp = api_client.post(
        "/api/v1/auth/google/",
        {
            "email": "google.customer@fixora.test",
            "full_name": "Google Customer",
        },
        format="json",
    )
    assert google_resp.status_code == 200
    assert google_resp.data["user"]["role"] == "CUSTOMER"
    assert google_resp.data["user"]["is_verified"] is True
    assert "access" in google_resp.data

    # Non-customer accounts (e.g. ADMIN) must be blocked from public Google Sign-In
    admin_google = api_client.post(
        "/api/v1/auth/google/",
        {
            "email": admin_user.email,
            "full_name": admin_user.full_name,
        },
        format="json",
    )
    assert admin_google.status_code in (401, 403)


@pytest.mark.django_db
def test_auto_assign_nearest_technician_supervisor_accept_calendar_rating_and_escalation(
    api_client,
    create_user,
    customer_user,
    seed_catalog,
    customer_address,
    future_date,
):
    # Supervisor monitoring account
    supervisor = create_user(
        "supervisor1@fixora.test",
        role=UserRole.SUPERVISOR,
        full_name="Supervisor Vikram",
    )

    # Technician 1 covers Hyderabad (500081)
    hyd_area = ServiceArea.objects.create(
        city="Hyderabad",
        state="Telangana",
        postal_code="500081",
        is_doorstep_supported=True,
        is_onsite_supported=True,
        is_active=True,
    )
    tech_hyd = create_user("tech_hyd@fixora.test", role=UserRole.TECHNICIAN, full_name="Hyd Tech")
    prof_hyd = TechnicianProfile.objects.create(
        user=tech_hyd,
        employee_code="TECH-HYD",
        years_experience=5,
        is_available=True,
    )
    prof_hyd.skills.add(seed_catalog["category"])
    prof_hyd.service_areas.add(hyd_area)

    # Technician 2 covers Bengaluru 560001 (exact match to customer_address)
    tech_blr = create_user("tech_blr@fixora.test", role=UserRole.TECHNICIAN, full_name="BLR Exact Tech")
    prof_blr = TechnicianProfile.objects.create(
        user=tech_blr,
        employee_code="TECH-BLR",
        years_experience=2,
        is_available=True,
    )
    prof_blr.skills.add(seed_catalog["category"])
    prof_blr.service_areas.add(seed_catalog["service_area"])

    # Verify customer address is Bengaluru 560001
    assert Address.objects.filter(pk=customer_address.id, postal_code="560001").exists()

    # Customer submits booking -> nearest Bengaluru tech & supervisor auto-assigned!
    api_client.force_authenticate(user=customer_user)
    booking = api_client.post(
        "/api/v1/repairs/",
        {
            "category": str(seed_catalog["category"].id),
            "brand": str(seed_catalog["brand"].id),
            "device_model": str(seed_catalog["model"].id),
            "issue_description": "Screen flickering intermittently",
            "service_type": "DOORSTEP_PICKUP",
            "pickup_address": str(customer_address.id),
            "scheduled_date": future_date,
            "time_slot": str(seed_catalog["time_slot"].id),
        },
        format="json",
    )
    assert booking.status_code == 201
    assert str(booking.data["assigned_technician"]) == str(tech_blr.id)
    assert str(booking.data["assigned_supervisor"]) == str(supervisor.id)
    assert booking.data["status"] == RepairStatus.TECHNICIAN_ASSIGNED
    repair_id = booking.data["id"]

    # Technician accepts assignment with calendar estimated completion date
    api_client.force_authenticate(user=tech_blr)
    assign_list = api_client.get(f"/api/v1/assignments/?repair_request={repair_id}")
    assert assign_list.status_code == 200
    assignment_id = assign_list.data["results"][0]["id"]

    est_date = (timezone.localdate() + timedelta(days=3)).isoformat()
    accept_resp = api_client.post(
        f"/api/v1/assignments/{assignment_id}/respond/",
        {"accept": True, "estimated_completion_date": est_date},
        format="json",
    )
    assert accept_resp.status_code == 200
    assert accept_resp.data["estimated_completion_date"] == est_date

    # Both Customer AND Technician escalate to Supervisor
    tech_esc = api_client.post(
        "/api/v1/feedback/escalations/",
        {
            "repair_request": repair_id,
            "category": "PARTS_ISSUE",
            "priority": "HIGH",
            "subject": "Display flex cable delayed at supplier",
            "description": "OEM display flex cable is delayed by 24h.",
        },
        format="json",
    )
    assert tech_esc.status_code == 201
    assert tech_esc.data["raised_by_role"] == "TECHNICIAN"
    assert str(tech_esc.data["supervisor"]) == str(supervisor.id)

    api_client.force_authenticate(user=customer_user)
    cust_esc = api_client.post(
        "/api/v1/feedback/escalations/",
        {
            "repair_request": repair_id,
            "category": "DELAY",
            "priority": "CRITICAL",
            "subject": "Need urgent update for travel tomorrow",
            "description": "Please confirm if completion stays on schedule.",
        },
        format="json",
    )
    assert cust_esc.status_code == 201
    assert cust_esc.data["raised_by_role"] == "CUSTOMER"

    # Supervisor dashboard sees repair + both escalations and resolves customer escalation
    api_client.force_authenticate(user=supervisor)
    sup_dash = api_client.get("/api/v1/dashboard/supervisor/")
    assert sup_dash.status_code == 200
    assert sup_dash.data["total_supervised"] == 1
    assert sup_dash.data["open_escalations"] == 2

    resolve_resp = api_client.post(
        f"/api/v1/feedback/escalations/{cust_esc.data['id']}/respond/",
        {"status": "RESOLVED", "supervisor_notes": "Coordinated express OEM part delivery."},
        format="json",
    )
    assert resolve_resp.status_code == 200
    assert resolve_resp.data["status"] == "RESOLVED"

    # Complete repair directly for review rating test
    RepairRequest.objects.filter(pk=repair_id).update(status=RepairStatus.DELIVERED)

    api_client.force_authenticate(user=customer_user)
    review_resp = api_client.post(
        "/api/v1/feedback/reviews/",
        {
            "repair_request": repair_id,
            "rating": 5,
            "technician_rating": 4,
            "comment": "Great overall workflow.",
            "technician_comment": "Polite and clear diagnostic explanation.",
        },
        format="json",
    )
    assert review_resp.status_code == 201
    assert str(review_resp.data["technician"]) == str(tech_blr.id)
    assert review_resp.data["technician_rating"] == 4

    detail = api_client.get(f"/api/v1/repairs/{repair_id}/")
    assert detail.status_code == 200
    assert detail.data["assigned_technician_info"]["average_rating"] == 4.0
    assert detail.data["assigned_technician_info"]["review_count"] == 1
