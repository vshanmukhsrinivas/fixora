"""Serializers for repair bookings, issues, private image metadata, and status history."""

from rest_framework import serializers

from apps.customers.models import Address
from apps.devices.models import Brand, DeviceCategory, DeviceModel, TimeSlot
from apps.devices.serializers import CustomerDeviceSerializer, TimeSlotSerializer
from apps.technicians.serializers import TechnicianSummarySerializer
from common.validators import validate_phone_number

from .models import (
    NotificationChannel,
    RepairImage,
    RepairIssue,
    RepairRequest,
    RepairStatusHistory,
    ServiceType,
)
from .state_machine import get_allowed_next_statuses


class RepairIssueSerializer(serializers.ModelSerializer):
    class Meta:
        model = RepairIssue
        fields = ["id", "suggested_issue", "title", "notes"]


class RepairImageSerializer(serializers.ModelSerializer):
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = RepairImage
        fields = ["id", "caption", "file_size", "content_type", "file_url", "created_at"]

    def get_file_url(self, obj) -> str:
        request = self.context.get("request")
        path = f"/api/v1/repairs/{obj.repair_request_id}/images/{obj.id}/file/"
        return request.build_absolute_uri(path) if request else path


class RepairStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source="changed_by.full_name", read_only=True, default="System")
    changed_by_role = serializers.CharField(source="changed_by.role", read_only=True, default="")

    class Meta:
        model = RepairStatusHistory
        fields = [
            "id",
            "from_status",
            "to_status",
            "changed_by_name",
            "changed_by_role",
            "note",
            "created_at",
        ]


class RepairRequestListSerializer(serializers.ModelSerializer):
    device_name = serializers.SerializerMethodField()
    category_name = serializers.CharField(source="device.category.name", read_only=True)
    customer_name = serializers.CharField(source="customer.full_name", read_only=True)
    assigned_technician_name = serializers.CharField(
        source="assigned_technician.full_name",
        read_only=True,
        default=None,
    )
    assigned_supervisor_name = serializers.CharField(
        source="assigned_supervisor.full_name",
        read_only=True,
        default=None,
    )
    time_slot_label = serializers.CharField(source="time_slot.label", read_only=True)
    latest_quotation_amount = serializers.SerializerMethodField()
    latest_quotation_status = serializers.SerializerMethodField()

    class Meta:
        model = RepairRequest
        fields = [
            "id",
            "reference_code",
            "customer",
            "customer_name",
            "device_name",
            "category_name",
            "service_type",
            "scheduled_date",
            "estimated_completion_date",
            "time_slot_label",
            "status",
            "assigned_technician_name",
            "assigned_supervisor_name",
            "is_quotation_approved",
            "latest_quotation_amount",
            "latest_quotation_status",
            "created_at",
            "updated_at",
        ]

    def get_device_name(self, obj) -> str:
        return f"{obj.device.brand_name} {obj.device.model_name}"

    def get_latest_quotation_amount(self, obj):
        latest = obj.quotations.order_by("-version").first()
        return str(latest.total_amount) if latest else None

    def get_latest_quotation_status(self, obj):
        latest = obj.quotations.order_by("-version").first()
        return latest.status if latest else None


class RepairRequestDetailSerializer(serializers.ModelSerializer):
    device = CustomerDeviceSerializer(read_only=True)
    time_slot = TimeSlotSerializer(read_only=True)
    issues = RepairIssueSerializer(many=True, read_only=True)
    images = RepairImageSerializer(many=True, read_only=True)
    status_history = RepairStatusHistorySerializer(many=True, read_only=True)
    customer_name = serializers.CharField(source="customer.full_name", read_only=True)
    assigned_technician_info = serializers.SerializerMethodField()
    assigned_supervisor_info = serializers.SerializerMethodField()
    allowed_next_statuses = serializers.SerializerMethodField()
    has_review = serializers.SerializerMethodField()
    escalations = serializers.SerializerMethodField()

    class Meta:
        model = RepairRequest
        fields = [
            "id",
            "reference_code",
            "customer",
            "customer_name",
            "device",
            "service_type",
            "pickup_address",
            "address_snapshot",
            "contact_name",
            "contact_phone",
            "contact_email",
            "notification_channel",
            "scheduled_date",
            "estimated_completion_date",
            "time_slot",
            "issue_description",
            "status",
            "assigned_technician",
            "assigned_technician_info",
            "assigned_supervisor",
            "assigned_supervisor_info",
            "is_quotation_approved",
            "allowed_next_statuses",
            "issues",
            "images",
            "status_history",
            "has_review",
            "escalations",
            "created_at",
            "updated_at",
        ]

    def get_assigned_technician_info(self, obj):
        if obj.assigned_technician and hasattr(obj.assigned_technician, "technician_profile"):
            return TechnicianSummarySerializer(obj.assigned_technician.technician_profile).data
        return None

    def get_assigned_supervisor_info(self, obj):
        sup = obj.assigned_supervisor
        if not sup:
            return None
        return {
            "id": str(sup.id),
            "full_name": sup.full_name,
            "email": sup.email,
            "phone": sup.phone,
            "role": sup.role,
        }

    def get_allowed_next_statuses(self, obj) -> list[str]:
        return get_allowed_next_statuses(obj.status)

    def get_has_review(self, obj) -> bool:
        return hasattr(obj, "review")

    def get_escalations(self, obj) -> list[dict]:
        return [
            {
                "id": str(esc.id),
                "escalation_code": esc.escalation_code,
                "raised_by": str(esc.raised_by_id),
                "raised_by_name": esc.raised_by.full_name,
                "raised_by_role": esc.raised_by_role,
                "category": esc.category,
                "priority": esc.priority,
                "subject": esc.subject,
                "description": esc.description,
                "status": esc.status,
                "supervisor_notes": esc.supervisor_notes,
                "created_at": esc.created_at.isoformat(),
                "resolved_at": esc.resolved_at.isoformat() if esc.resolved_at else None,
            }
            for esc in obj.escalations.select_related("raised_by").order_by("-created_at")
        ]


class CreateRepairRequestSerializer(serializers.Serializer):
    category = serializers.PrimaryKeyRelatedField(queryset=DeviceCategory.objects.all())
    brand = serializers.PrimaryKeyRelatedField(queryset=Brand.objects.all(), required=False, allow_null=True)
    device_model = serializers.PrimaryKeyRelatedField(
        queryset=DeviceModel.objects.all(),
        required=False,
        allow_null=True,
    )
    brand_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    model_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    approximate_age = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")
    warranty_status = serializers.CharField(max_length=25, required=False, default="UNKNOWN")
    serial_number = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")

    suggested_issue_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        default=list,
    )
    custom_issues = serializers.ListField(
        child=serializers.CharField(max_length=160),
        required=False,
        default=list,
    )
    issue_description = serializers.CharField(min_length=5)

    service_type = serializers.ChoiceField(choices=ServiceType.choices)
    pickup_address = serializers.PrimaryKeyRelatedField(
        queryset=Address.objects.all(),
        required=False,
        allow_null=True,
    )
    contact_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    contact_phone = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    contact_email = serializers.EmailField(required=False, allow_blank=True, default=None, allow_null=True)
    notification_channel = serializers.ChoiceField(
        choices=NotificationChannel.choices,
        required=False,
        default=NotificationChannel.AUTO,
    )

    scheduled_date = serializers.DateField()
    time_slot = serializers.PrimaryKeyRelatedField(queryset=TimeSlot.objects.all())

    def validate_contact_phone(self, value: str) -> str:
        return validate_phone_number(value, required=False)

    def validate_issue_description(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise serializers.ValidationError("Please describe the issue in at least 5 characters.")
        return cleaned


class RepairStatusTransitionSerializer(serializers.Serializer):
    status = serializers.CharField(max_length=32)
    note = serializers.CharField(required=False, allow_blank=True, default="")
