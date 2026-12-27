"""Authentication, JWT rotation, password reset, and RBAC / object-level authorization tests."""

import pytest
from django.core import mail


@pytest.mark.django_db
def test_registration_forces_customer_role_and_supports_jwt_logout(api_client):
    resp = api_client.post(
        "/api/v1/auth/register/",
        {
            "email": "NewUser@Fixora.test",
            "full_name": "New Customer",
            "phone": "+919999999999",
            "password": "VeryStrongPassword@99",
            "role": "ADMIN",  # Must be ignored by backend
        },
        format="json",
    )
    assert resp.status_code == 201
    assert resp.data["user"]["role"] == "CUSTOMER"
    assert resp.data["user"]["email"] == "newuser@fixora.test"
    access = resp.data["access"]
    refresh = resp.data["refresh"]

    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    me_resp = api_client.get("/api/v1/auth/me/")
    assert me_resp.status_code == 200
    assert me_resp.data["email"] == "newuser@fixora.test"

    # Logout blacklists refresh token
    logout_resp = api_client.post("/api/v1/auth/logout/", {"refresh": refresh}, format="json")
    assert logout_resp.status_code == 200

    refresh_resp = api_client.post("/api/v1/auth/refresh/", {"refresh": refresh}, format="json")
    assert refresh_resp.status_code == 401


@pytest.mark.django_db
def test_password_reset_single_use_flow(api_client, customer_user):
    resp = api_client.post(
        "/api/v1/auth/password-reset/",
        {"email": customer_user.email},
        format="json",
    )
    assert resp.status_code == 200
    assert len(mail.outbox) == 1
    body = mail.outbox[0].body
    raw_token = body.split("token=")[1].splitlines()[0].strip()

    confirm_resp = api_client.post(
        "/api/v1/auth/password-reset/confirm/",
        {"token": raw_token, "new_password": "ResetPassword@456"},
        format="json",
    )
    assert confirm_resp.status_code == 200

    # Replay of same token must fail
    replay_resp = api_client.post(
        "/api/v1/auth/password-reset/confirm/",
        {"token": raw_token, "new_password": "AnotherPassword@789"},
        format="json",
    )
    assert replay_resp.status_code == 400

    # New password works
    login_resp = api_client.post(
        "/api/v1/auth/login/",
        {"email": customer_user.email, "password": "ResetPassword@456"},
        format="json",
    )
    assert login_resp.status_code == 200


@pytest.mark.django_db
def test_role_and_object_isolation(
    api_client,
    customer_user,
    other_customer,
    technician_user,
    other_technician,
    admin_user,
    seed_catalog,
    customer_address,
    future_date,
):
    # Customer 1 creates a repair
    api_client.force_authenticate(user=customer_user)
    create_resp = api_client.post(
        "/api/v1/repairs/",
        {
            "category": str(seed_catalog["category"].id),
            "brand": str(seed_catalog["brand"].id),
            "device_model": str(seed_catalog["model"].id),
            "issue_description": "Cracked screen after drop",
            "service_type": "DOORSTEP_PICKUP",
            "pickup_address": str(customer_address.id),
            "scheduled_date": future_date,
            "time_slot": str(seed_catalog["time_slot"].id),
        },
        format="json",
    )
    assert create_resp.status_code == 201
    repair_id = create_resp.data["id"]

    # Customer 2 cannot view Customer 1's repair or analytics
    api_client.force_authenticate(user=other_customer)
    assert api_client.get(f"/api/v1/repairs/{repair_id}/").status_code == 404
    assert api_client.get("/api/v1/admin/analytics/").status_code == 403

    # Admin assigns Technician 1
    api_client.force_authenticate(user=admin_user)
    assign_resp = api_client.post(
        f"/api/v1/assignments/repairs/{repair_id}/assign/",
        {"technician_id": str(technician_user.id)},
        format="json",
    )
    assert assign_resp.status_code == 201

    # Unassigned Technician 2 cannot access or submit diagnosis
    api_client.force_authenticate(user=other_technician)
    assert api_client.get(f"/api/v1/repairs/{repair_id}/").status_code == 404
    assert (
        api_client.post(
            f"/api/v1/diagnosis/repairs/{repair_id}/",
            {"diagnosis_summary": "Unauthorized attempt", "recommended_repair": "Replace display"},
            format="json",
        ).status_code
        == 403
    )
