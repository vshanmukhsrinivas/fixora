"""Serializers for technician profiles and admin management."""

from django.contrib.auth.password_validation import validate_password
from django.db.models import Avg
from django.db.models.functions import Coalesce
from rest_framework import serializers

from apps.devices.models import DeviceCategory, ServiceArea
from apps.devices.serializers import DeviceCategorySerializer, ServiceAreaSerializer
from apps.reviews.models import Review
from common.validators import validate_phone_number

from .models import TechnicianProfile


def _tech_rating_stats(user) -> tuple[float | None, int]:
    reviews = Review.objects.filter(technician=user)
    count = reviews.count()
    if count == 0:
        return None, 0
    avg_val = reviews.aggregate(
        avg=Avg(Coalesce("technician_rating", "rating"))
    )["avg"]
    return (round(float(avg_val), 1) if avg_val is not None else None), count


class TechnicianSummarySerializer(serializers.ModelSerializer):
    """Minimal safe technician info exposed to customers when assigned."""

    user_id = serializers.UUIDField(source="user.id", read_only=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    phone = serializers.CharField(source="user.phone", read_only=True)
    average_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()

    class Meta:
        model = TechnicianProfile
        fields = [
            "id",
            "user_id",
            "full_name",
            "phone",
            "employee_code",
            "years_experience",
            "average_rating",
            "review_count",
        ]

    def get_average_rating(self, obj):
        return _tech_rating_stats(obj.user)[0]

    def get_review_count(self, obj) -> int:
        return _tech_rating_stats(obj.user)[1]


class TechnicianProfileSerializer(serializers.ModelSerializer):
    user_id = serializers.UUIDField(source="user.id", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    phone = serializers.CharField(source="user.phone", read_only=True)
    is_active = serializers.BooleanField(source="user.is_active", read_only=True)
    skills = DeviceCategorySerializer(many=True, read_only=True)
    service_areas = ServiceAreaSerializer(many=True, read_only=True)
    active_jobs_count = serializers.SerializerMethodField()
    average_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()

    class Meta:
        model = TechnicianProfile
        fields = [
            "id",
            "user_id",
            "email",
            "full_name",
            "phone",
            "is_active",
            "employee_code",
            "skills",
            "service_areas",
            "bio",
            "years_experience",
            "is_available",
            "max_concurrent_jobs",
            "active_jobs_count",
            "average_rating",
            "review_count",
            "created_at",
        ]

    def get_active_jobs_count(self, obj) -> int:
        terminal = ("DELIVERED", "CLOSED", "REJECTED", "CANCELLED", "REPAIR_NOT_POSSIBLE")
        return obj.user.assigned_repairs.exclude(status__in=terminal).count()

    def get_average_rating(self, obj):
        return _tech_rating_stats(obj.user)[0]

    def get_review_count(self, obj) -> int:
        return _tech_rating_stats(obj.user)[1]


class AdminCreateTechnicianSerializer(serializers.Serializer):
    email = serializers.EmailField()
    full_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    password = serializers.CharField(write_only=True, min_length=8)
    employee_code = serializers.CharField(max_length=30, required=False, allow_blank=True)
    years_experience = serializers.IntegerField(min_value=0, default=1)
    bio = serializers.CharField(required=False, allow_blank=True, default="")
    is_available = serializers.BooleanField(default=True)
    max_concurrent_jobs = serializers.IntegerField(min_value=1, max_value=30, default=5)
    skill_ids = serializers.PrimaryKeyRelatedField(
        queryset=DeviceCategory.objects.all(),
        many=True,
        required=False,
    )
    service_area_ids = serializers.PrimaryKeyRelatedField(
        queryset=ServiceArea.objects.all(),
        many=True,
        required=False,
    )

    def validate_phone(self, value: str) -> str:
        return validate_phone_number(value, required=False)

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value


class AdminUpdateTechnicianSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, required=False)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    is_active = serializers.BooleanField(required=False)
    years_experience = serializers.IntegerField(min_value=0, required=False)
    bio = serializers.CharField(required=False, allow_blank=True)
    is_available = serializers.BooleanField(required=False)
    max_concurrent_jobs = serializers.IntegerField(min_value=1, max_value=30, required=False)
    skill_ids = serializers.PrimaryKeyRelatedField(
        queryset=DeviceCategory.objects.all(),
        many=True,
        required=False,
    )
    service_area_ids = serializers.PrimaryKeyRelatedField(
        queryset=ServiceArea.objects.all(),
        many=True,
        required=False,
    )
