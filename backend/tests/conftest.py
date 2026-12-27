"""Shared pytest fixtures for Fixora backend test suite."""

import io
from datetime import date, time, timedelta
from decimal import Decimal

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import User, UserRole
from apps.customers.models import Address, CustomerProfile
from apps.devices.models import (
    Brand,
    DeviceCategory,
    DeviceModel,
    ServiceArea,
    SuggestedIssue,
    TimeSlot,
)
from apps.technicians.models import TechnicianProfile


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def create_user(db):
    def _make(email: str, password: str = "StrongPass@123", role: str = UserRole.CUSTOMER, full_name: str = "Test User"):
        user = User.objects.create_user(
            email=email,
            password=password,
            role=role,
            full_name=full_name,
            phone="+919876543210",
            is_verified=True,
        )
        if role == UserRole.CUSTOMER:
            CustomerProfile.objects.get_or_create(user=user)
        return user

    return _make


@pytest.fixture
def customer_user(create_user):
    return create_user("customer1@fixora.test", role=UserRole.CUSTOMER, full_name="Customer One")


@pytest.fixture
def other_customer(create_user):
    return create_user("customer2@fixora.test", role=UserRole.CUSTOMER, full_name="Customer Two")


@pytest.fixture
def technician_user(create_user, seed_catalog):
    user = create_user("tech1@fixora.test", role=UserRole.TECHNICIAN, full_name="Tech One")
    profile = TechnicianProfile.objects.create(
        user=user,
        employee_code="TECH-T01",
        years_experience=4,
        is_available=True,
        max_concurrent_jobs=5,
    )
    profile.skills.add(seed_catalog["category"])
    profile.service_areas.add(seed_catalog["service_area"])
    return user


@pytest.fixture
def other_technician(create_user, seed_catalog):
    user = create_user("tech2@fixora.test", role=UserRole.TECHNICIAN, full_name="Tech Two")
    profile = TechnicianProfile.objects.create(
        user=user,
        employee_code="TECH-T02",
        years_experience=3,
        is_available=True,
        max_concurrent_jobs=5,
    )
    profile.skills.add(seed_catalog["category"])
    profile.service_areas.add(seed_catalog["service_area"])
    return user


@pytest.fixture
def admin_user(create_user):
    return create_user("admin@fixora.test", role=UserRole.ADMIN, full_name="Admin User")


@pytest.fixture
def seed_catalog(db):
    category = DeviceCategory.objects.create(
        name="Smartphone",
        slug="smartphone",
        supports_onsite=False,
        starting_price=Decimal("499.00"),
    )
    brand = Brand.objects.create(name="Apple", slug="apple")
    model = DeviceModel.objects.create(category=category, brand=brand, name="iPhone 15")
    issue = SuggestedIssue.objects.create(
        category=category,
        title="Broken or cracked screen",
        estimated_starting_price=Decimal("1999.00"),
        is_popular=True,
    )
    service_area = ServiceArea.objects.create(
        city="Bengaluru",
        state="Karnataka",
        postal_code="560001",
        is_doorstep_supported=True,
        is_onsite_supported=False,
    )
    time_slot = TimeSlot.objects.create(
        label="09:00 AM - 12:00 PM",
        start_time=time(9, 0),
        end_time=time(12, 0),
        max_bookings_per_day=5,
    )
    return {
        "category": category,
        "brand": brand,
        "model": model,
        "issue": issue,
        "service_area": service_area,
        "time_slot": time_slot,
    }


@pytest.fixture
def customer_address(customer_user):
    return Address.objects.create(
        customer=customer_user,
        label="Home",
        recipient_name="Customer One",
        phone="+919876543210",
        line1="100 Residency Road",
        city="Bengaluru",
        state="Karnataka",
        postal_code="560001",
        is_default=True,
    )


@pytest.fixture
def sample_png_file():
    buf = io.BytesIO()
    img = Image.new("RGB", (64, 64), color=(37, 99, 235))
    img.save(buf, format="PNG")
    buf.seek(0)
    return SimpleUploadedFile("damage.png", buf.read(), content_type="image/png")


@pytest.fixture
def future_date():
    return (date.today() + timedelta(days=2)).isoformat()
