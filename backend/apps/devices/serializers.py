"""Serializers for device catalogue, service areas, time slots, and customer devices."""

from rest_framework import serializers

from common.validators import validate_postal_code

from .models import (
    Brand,
    CustomerDevice,
    DeviceCategory,
    DeviceModel,
    ServiceArea,
    SuggestedIssue,
    TimeSlot,
)


class SuggestedIssueSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)

    class Meta:
        model = SuggestedIssue
        fields = [
            "id",
            "category",
            "category_name",
            "title",
            "symptom_code",
            "description",
            "base_part_cost",
            "base_labour_cost",
            "estimated_starting_price",
            "is_popular",
            "is_active",
        ]


class DeviceCategorySerializer(serializers.ModelSerializer):
    suggested_issues = SuggestedIssueSerializer(many=True, read_only=True)

    class Meta:
        model = DeviceCategory
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "icon_name",
            "supports_onsite",
            "starting_price",
            "display_order",
            "is_active",
            "suggested_issues",
        ]


class BrandSerializer(serializers.ModelSerializer):
    class Meta:
        model = Brand
        fields = ["id", "name", "slug", "logo_url", "is_active"]


class DeviceModelSerializer(serializers.ModelSerializer):
    brand_name = serializers.CharField(source="brand.name", read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True)

    class Meta:
        model = DeviceModel
        fields = [
            "id",
            "category",
            "category_name",
            "brand",
            "brand_name",
            "name",
            "model_code",
            "launch_date",
            "tier_multiplier",
            "is_active",
        ]


class ServiceAreaSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceArea
        fields = [
            "id",
            "city",
            "state",
            "postal_code",
            "is_doorstep_supported",
            "is_onsite_supported",
            "is_active",
        ]

    def validate_postal_code(self, value: str) -> str:
        return validate_postal_code(value)


class TimeSlotSerializer(serializers.ModelSerializer):
    class Meta:
        model = TimeSlot
        fields = [
            "id",
            "label",
            "start_time",
            "end_time",
            "max_bookings_per_day",
            "is_active",
        ]


class CustomerDeviceSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)

    class Meta:
        model = CustomerDevice
        fields = [
            "id",
            "category",
            "category_name",
            "brand",
            "device_model",
            "brand_name",
            "model_name",
            "is_model_verified",
            "approximate_age",
            "warranty_status",
            "serial_number",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]
