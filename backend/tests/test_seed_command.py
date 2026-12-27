"""Verify seed_fixora management command and OpenAPI schema generation."""

import pytest
from django.core.management import call_command

from apps.accounts.models import User
from apps.devices.models import DeviceCategory, ServiceArea, TimeSlot


@pytest.mark.django_db
def test_seed_fixora_command_is_idempotent():
    call_command("seed_fixora", with_demo_users=True)
    call_command("seed_fixora", with_demo_users=True)

    assert DeviceCategory.objects.count() == 10
    assert ServiceArea.objects.count() >= 5
    assert TimeSlot.objects.count() == 4
    assert User.objects.filter(email="admin@fixora.local", role="ADMIN").exists()
    assert User.objects.filter(email="tech@fixora.local", role="TECHNICIAN").exists()
    assert User.objects.filter(email="customer@fixora.local", role="CUSTOMER").exists()


@pytest.mark.django_db
def test_health_and_openapi_schema_endpoints(api_client):
    assert api_client.get("/api/v1/health/").status_code == 200
    schema_resp = api_client.get("/api/v1/schema/")
    assert schema_resp.status_code == 200
