"""Serializers for customer profile and addresses."""

from rest_framework import serializers

from common.validators import validate_phone_number, validate_postal_code

from .models import Address, CustomerProfile


class CustomerProfileSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email", read_only=True)
    full_name = serializers.CharField(source="user.full_name", min_length=2)
    phone = serializers.CharField(source="user.phone", allow_blank=True, required=False)

    class Meta:
        model = CustomerProfile
        fields = [
            "id",
            "email",
            "full_name",
            "phone",
            "preferred_contact_method",
            "alternate_phone",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "email", "created_at", "updated_at"]

    def validate_phone(self, value: str) -> str:
        return validate_phone_number(value, required=False)

    def validate_alternate_phone(self, value: str) -> str:
        return validate_phone_number(value, required=False)

    def update(self, instance, validated_data):
        user_data = validated_data.pop("user", {})
        if user_data:
            user = instance.user
            if "full_name" in user_data:
                user.full_name = user_data["full_name"]
            if "phone" in user_data:
                user.phone = user_data["phone"]
            user.save(update_fields=["full_name", "phone", "updated_at"])
        return super().update(instance, validated_data)


class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = [
            "id",
            "label",
            "recipient_name",
            "phone",
            "line1",
            "line2",
            "landmark",
            "city",
            "state",
            "postal_code",
            "is_default",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_phone(self, value: str) -> str:
        return validate_phone_number(value, required=True)

    def validate_postal_code(self, value: str) -> str:
        return validate_postal_code(value)

    def validate_line1(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 4:
            raise serializers.ValidationError("Enter a complete street address (at least 4 characters).")
        if len(cleaned) > 250:
            raise serializers.ValidationError("Address line must not exceed 250 characters.")
        return cleaned
