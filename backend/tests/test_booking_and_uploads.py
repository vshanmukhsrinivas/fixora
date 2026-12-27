"""Booking validations, service area coverage, slot limits, and private image uploads."""

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.customers.models import Address


@pytest.mark.django_db
def test_booking_validates_service_area_and_private_image_uploads(
    api_client,
    customer_user,
    other_customer,
    seed_catalog,
    customer_address,
    sample_png_file,
    future_date,
):
    api_client.force_authenticate(user=customer_user)

    # Unsupported postal code must be rejected
    unsupported_addr = Address.objects.create(
        customer=customer_user,
        label="Remote",
        recipient_name="Customer One",
        phone="+919876543210",
        line1="Remote Street",
        city="Unknown",
        state="Karnataka",
        postal_code="999999",
    )
    bad_resp = api_client.post(
        "/api/v1/repairs/",
        {
            "category": str(seed_catalog["category"].id),
            "brand_name": "Apple",
            "model_name": "iPhone 15",
            "issue_description": "Battery draining quickly",
            "service_type": "DOORSTEP_PICKUP",
            "pickup_address": str(unsupported_addr.id),
            "scheduled_date": future_date,
            "time_slot": str(seed_catalog["time_slot"].id),
        },
        format="json",
    )
    assert bad_resp.status_code == 400

    # Valid booking succeeds with unique FXR reference
    good_resp = api_client.post(
        "/api/v1/repairs/",
        {
            "category": str(seed_catalog["category"].id),
            "brand": str(seed_catalog["brand"].id),
            "device_model": str(seed_catalog["model"].id),
            "suggested_issue_ids": [str(seed_catalog["issue"].id)],
            "issue_description": "Screen glass shattered on bottom right corner",
            "service_type": "DOORSTEP_PICKUP",
            "pickup_address": str(customer_address.id),
            "scheduled_date": future_date,
            "time_slot": str(seed_catalog["time_slot"].id),
        },
        format="json",
    )
    assert good_resp.status_code == 201
    repair_id = good_resp.data["id"]
    assert good_resp.data["reference_code"].startswith("FXR-")

    # Spoofed non-image file must be rejected
    fake_file = SimpleUploadedFile("exploit.png", b"not-a-real-image", content_type="image/png")
    bad_upload = api_client.post(
        f"/api/v1/repairs/{repair_id}/images/",
        {"images": [fake_file]},
        format="multipart",
    )
    assert bad_upload.status_code == 400

    # Real PNG upload succeeds and is private
    upload_resp = api_client.post(
        f"/api/v1/repairs/{repair_id}/images/",
        {"images": [sample_png_file], "caption": "Front screen crack"},
        format="multipart",
    )
    assert upload_resp.status_code == 201
    image_id = upload_resp.data[0]["id"]

    # Owning customer can retrieve image bytes
    assert api_client.get(f"/api/v1/repairs/{repair_id}/images/{image_id}/file/").status_code == 200

    # Other customer or anonymous user cannot fetch private customer upload
    api_client.force_authenticate(user=other_customer)
    assert api_client.get(f"/api/v1/repairs/{repair_id}/images/{image_id}/file/").status_code == 403

    api_client.force_authenticate(user=None)
    assert api_client.get(f"/api/v1/repairs/{repair_id}/images/{image_id}/file/").status_code == 401
