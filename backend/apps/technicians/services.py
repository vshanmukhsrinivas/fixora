"""Business logic for onboarding, updating, and deactivating technicians."""

import logging
import uuid

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.accounts.models import User, UserRole

from .models import TechnicianProfile

logger = logging.getLogger("fixora.technicians")


def _generate_employee_code() -> str:
    return f"TECH-{uuid.uuid4().hex[:6].upper()}"


@transaction.atomic
def create_technician(
    *,
    email: str,
    password: str,
    full_name: str,
    phone: str = "",
    employee_code: str | None = None,
    years_experience: int = 1,
    bio: str = "",
    is_available: bool = True,
    max_concurrent_jobs: int = 5,
    skill_ids: list | None = None,
    service_area_ids: list | None = None,
) -> TechnicianProfile:
    normalized_email = email.strip().lower()
    if User.objects.filter(email__iexact=normalized_email).exists():
        raise ValidationError({"email": "A user with this email already exists."})

    code = (employee_code or _generate_employee_code()).strip().upper()
    if TechnicianProfile.objects.filter(employee_code=code).exists():
        raise ValidationError({"employee_code": "Employee code already exists."})

    user = User.objects.create_user(
        email=normalized_email,
        password=password,
        full_name=full_name.strip(),
        phone=phone.strip(),
        role=UserRole.TECHNICIAN,
        is_verified=True,
    )
    profile = TechnicianProfile.objects.create(
        user=user,
        employee_code=code,
        years_experience=years_experience,
        bio=bio,
        is_available=is_available,
        max_concurrent_jobs=max_concurrent_jobs,
    )
    if skill_ids:
        profile.skills.set(skill_ids)
    if service_area_ids:
        profile.service_areas.set(service_area_ids)

    logger.info("Admin created technician profile_id=%s code=%s", profile.id, profile.employee_code)
    return profile


@transaction.atomic
def update_technician(profile: TechnicianProfile, validated_data: dict) -> TechnicianProfile:
    user_fields = {}
    for field in ("full_name", "phone", "is_active"):
        if field in validated_data:
            user_fields[field] = validated_data.pop(field)

    if user_fields:
        for k, v in user_fields.items():
            setattr(profile.user, k, v)
        profile.user.save(update_fields=[*user_fields.keys(), "updated_at"])

    skill_ids = validated_data.pop("skill_ids", None)
    service_area_ids = validated_data.pop("service_area_ids", None)

    for k, v in validated_data.items():
        setattr(profile, k, v)
    profile.save()

    if skill_ids is not None:
        profile.skills.set(skill_ids)
    if service_area_ids is not None:
        profile.service_areas.set(service_area_ids)

    return profile


@transaction.atomic
def deactivate_technician(profile: TechnicianProfile) -> TechnicianProfile:
    profile.is_available = False
    profile.save(update_fields=["is_available", "updated_at"])
    profile.user.is_active = False
    profile.user.save(update_fields=["is_active", "updated_at"])
    logger.info("Deactivated technician profile_id=%s", profile.id)
    return profile
