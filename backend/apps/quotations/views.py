"""Serializers and views for versioned quotations and customer responses."""

from decimal import Decimal

from rest_framework import generics, serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.repairs.models import RepairRequest
from apps.repairs.views import _authorize_repair_access
from common.permissions import IsCustomer
from common.throttling import QuotationRateThrottle

from .models import Quotation, QuotationItem
from .services import create_quotation, respond_to_quotation


class QuotationItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = QuotationItem
        fields = ["id", "item_type", "description", "quantity", "unit_price", "line_total"]


class QuotationSerializer(serializers.ModelSerializer):
    items = QuotationItemSerializer(many=True, read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)
    repair_reference = serializers.CharField(source="repair_request.reference_code", read_only=True)

    class Meta:
        model = Quotation
        fields = [
            "id",
            "repair_request",
            "repair_reference",
            "created_by",
            "created_by_name",
            "version",
            "status",
            "parts_cost",
            "labour_cost",
            "tax_amount",
            "other_charges",
            "total_amount",
            "estimated_completion_date",
            "valid_until",
            "notes",
            "customer_note",
            "responded_at",
            "items",
            "created_at",
        ]


class QuotationItemInputSerializer(serializers.Serializer):
    item_type = serializers.ChoiceField(choices=QuotationItem.ItemType.choices)
    description = serializers.CharField(max_length=255)
    quantity = serializers.IntegerField(min_value=1, default=1)
    unit_price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.00"))


class CreateQuotationInputSerializer(serializers.Serializer):
    items = QuotationItemInputSerializer(many=True, min_length=1)
    tax_rate_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=False,
        default=Decimal("18.00"),
        min_value=Decimal("0.00"),
        max_value=Decimal("50.00"),
    )
    estimated_completion_date = serializers.DateField(required=False, allow_null=True)
    valid_until = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class QuotationResponseInputSerializer(serializers.Serializer):
    note = serializers.CharField(required=False, allow_blank=True, default="")


class RepairQuotationsView(APIView):
    """List all quotation versions for a repair or issue a new quotation version."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [QuotationRateThrottle]

    def get(self, request, repair_id):
        repair = generics.get_object_or_404(RepairRequest, pk=repair_id)
        _authorize_repair_access(repair, request.user)
        qs = repair.quotations.prefetch_related("items").select_related("created_by").order_by("-version")
        return Response(QuotationSerializer(qs, many=True).data)

    def post(self, request, repair_id):
        serializer = CreateQuotationInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        quotation = create_quotation(
            repair_id=repair_id,
            actor=request.user,
            items_data=serializer.validated_data["items"],
            tax_rate_percent=serializer.validated_data.get("tax_rate_percent", Decimal("18.00")),
            estimated_completion_date=serializer.validated_data.get("estimated_completion_date"),
            valid_until=serializer.validated_data.get("valid_until"),
            notes=serializer.validated_data.get("notes", ""),
        )
        return Response(QuotationSerializer(quotation).data, status=status.HTTP_201_CREATED)


class QuotationActionView(APIView):
    """Customer actions: approve, reject, or request clarification."""

    permission_classes = [IsCustomer]
    throttle_classes = [QuotationRateThrottle]
    action_type: str = "APPROVE"

    def post(self, request, pk):
        serializer = QuotationResponseInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        quotation = respond_to_quotation(
            quotation_id=pk,
            customer_user=request.user,
            action=self.action_type,
            note=serializer.validated_data.get("note", ""),
        )
        return Response(QuotationSerializer(quotation).data)
