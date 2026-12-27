"""Public catalogue, adaptive diagnostic triage, dynamic estimator, and admin config endpoints."""

from rest_framework import generics, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsAdminRole
from common.throttling import CoverageRateThrottle, TriageEstimateRateThrottle
from common.validators import validate_postal_code

from .estimator import calculate_repair_estimate, evaluate_diagnostic_triage
from .models import (
    Brand,
    DeviceCategory,
    DeviceModel,
    ServiceArea,
    SuggestedIssue,
    TimeSlot,
)
from .serializers import (
    BrandSerializer,
    DeviceCategorySerializer,
    DeviceModelSerializer,
    ServiceAreaSerializer,
    SuggestedIssueSerializer,
    TimeSlotSerializer,
)
from .validators import inspect_model_input


class _PublicReadAdminWriteMixin:
    """Allow unauthenticated reads of active catalog items; restrict writes to ADMIN."""

    def get_permissions(self):
        if self.action in ("list", "retrieve", "check_coverage"):
            return [AllowAny()]
        return [IsAdminRole()]


class DeviceCategoryViewSet(_PublicReadAdminWriteMixin, viewsets.ModelViewSet):
    serializer_class = DeviceCategorySerializer
    pagination_class = None

    def get_queryset(self):
        qs = DeviceCategory.objects.prefetch_related("suggested_issues")
        if self.request.user.is_authenticated and self.request.user.role == "ADMIN":
            return qs
        return qs.filter(is_active=True)


class BrandViewSet(_PublicReadAdminWriteMixin, viewsets.ModelViewSet):
    serializer_class = BrandSerializer
    pagination_class = None
    search_fields = ["name"]

    def get_queryset(self):
        qs = Brand.objects.all()
        if not (self.request.user.is_authenticated and self.request.user.role == "ADMIN"):
            qs = qs.filter(is_active=True)
        category_id = self.request.query_params.get("category")
        if category_id:
            qs = qs.filter(models__category_id=category_id, models__is_active=True).distinct()
        return qs


class DeviceModelViewSet(_PublicReadAdminWriteMixin, viewsets.ModelViewSet):
    serializer_class = DeviceModelSerializer
    pagination_class = None
    filterset_fields = ["category", "brand"]
    search_fields = ["name", "brand__name"]

    def get_queryset(self):
        qs = DeviceModel.objects.select_related("category", "brand")
        if self.request.user.is_authenticated and self.request.user.role == "ADMIN":
            return qs
        return qs.filter(is_active=True)


class SuggestedIssueViewSet(_PublicReadAdminWriteMixin, viewsets.ModelViewSet):
    serializer_class = SuggestedIssueSerializer
    pagination_class = None
    filterset_fields = ["category", "is_popular"]

    def get_queryset(self):
        qs = SuggestedIssue.objects.select_related("category")
        if self.request.user.is_authenticated and self.request.user.role == "ADMIN":
            return qs
        return qs.filter(is_active=True)


class ServiceAreaViewSet(_PublicReadAdminWriteMixin, viewsets.ModelViewSet):
    serializer_class = ServiceAreaSerializer
    pagination_class = None
    search_fields = ["city", "postal_code", "state"]

    def get_queryset(self):
        qs = ServiceArea.objects.all()
        if self.request.user.is_authenticated and self.request.user.role == "ADMIN":
            return qs
        return qs.filter(is_active=True)

    @action(detail=False, methods=["get"], url_path="check-coverage", throttle_classes=[CoverageRateThrottle])
    def check_coverage(self, request):
        raw_postal = (request.query_params.get("postal_code") or "").strip()
        if not raw_postal:
            return Response({"covered": False, "detail": "postal_code query param is required."}, status=400)
        postal_code = validate_postal_code(raw_postal)
        active_areas = ServiceArea.objects.filter(is_active=True)
        area = active_areas.filter(postal_code=postal_code).first()
        available_areas = ServiceAreaSerializer(active_areas, many=True).data
        if not area:
            return Response(
                {
                    "covered": False,
                    "postal_code": postal_code,
                    "available_areas": available_areas,
                }
            )
        return Response(
            {
                "covered": True,
                "area": ServiceAreaSerializer(area).data,
                "available_areas": available_areas,
            }
        )


class TimeSlotViewSet(_PublicReadAdminWriteMixin, viewsets.ModelViewSet):
    serializer_class = TimeSlotSerializer
    pagination_class = None

    def get_queryset(self):
        qs = TimeSlot.objects.all()
        if self.request.user.is_authenticated and self.request.user.role == "ADMIN":
            return qs
        return qs.filter(is_active=True)


class TriageAnswerSerializer(serializers.Serializer):
    question_id = serializers.CharField(max_length=60)
    answer = serializers.CharField(max_length=60)


class TriageRequestSerializer(serializers.Serializer):
    category_id = serializers.UUIDField()
    answers = TriageAnswerSerializer(many=True, default=list)


class DeviceTriageView(APIView):
    """Minimal-question adaptive diagnostic assistant for users selecting 'Other'."""

    permission_classes = [AllowAny]
    throttle_classes = [TriageEstimateRateThrottle]

    def post(self, request):
        serializer = TriageRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        category = generics.get_object_or_404(
            DeviceCategory,
            pk=serializer.validated_data["category_id"],
            is_active=True,
        )
        result = evaluate_diagnostic_triage(
            category=category,
            answers=serializer.validated_data.get("answers", []),
        )
        return Response(result)


class ConditionInputSerializer(serializers.Serializer):
    powers_on = serializers.BooleanField(default=True)
    physical_damage = serializers.ChoiceField(choices=["NONE", "MINOR", "SEVERE"], default="NONE")
    liquid_exposure = serializers.BooleanField(default=False)
    severity = serializers.ChoiceField(choices=["LOW", "MODERATE", "HIGH"], default="MODERATE")
    age_years = serializers.IntegerField(min_value=0, max_value=10, default=1)


class EstimateRequestSerializer(serializers.Serializer):
    category_id = serializers.UUIDField()
    device_model_id = serializers.UUIDField(required=False, allow_null=True)
    issue_id = serializers.UUIDField(required=False, allow_null=True)
    condition = ConditionInputSerializer(default=dict)


class DeviceEstimateView(APIView):
    """Dynamically calculate repair estimate from device model, issue, and user condition inputs."""

    permission_classes = [AllowAny]
    throttle_classes = [TriageEstimateRateThrottle]

    def post(self, request):
        serializer = EstimateRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        category = generics.get_object_or_404(DeviceCategory, pk=data["category_id"], is_active=True)
        device_model = None
        if data.get("device_model_id"):
            device_model = DeviceModel.objects.select_related("brand").filter(
                pk=data["device_model_id"],
                category=category,
                is_active=True,
            ).first()

        issue = None
        if data.get("issue_id"):
            issue = SuggestedIssue.objects.filter(
                pk=data["issue_id"],
                category=category,
                is_active=True,
            ).first()

        estimate = calculate_repair_estimate(
            category=category,
            device_model=device_model,
            issue=issue,
            condition=data.get("condition", {}),
        )
        return Response(estimate)


class ValidateModelInputSerializer(serializers.Serializer):
    category_id = serializers.UUIDField()
    brand_id = serializers.UUIDField(required=False, allow_null=True)
    brand_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    model_name = serializers.CharField(max_length=150)


class ValidateModelView(APIView):
    """Validate manual model entry against brand/category rules and suggest canonical matches."""

    permission_classes = [AllowAny]
    throttle_classes = [TriageEstimateRateThrottle]

    def post(self, request):
        serializer = ValidateModelInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        category = generics.get_object_or_404(DeviceCategory, pk=data["category_id"], is_active=True)
        brand = None
        if data.get("brand_id"):
            brand = Brand.objects.filter(pk=data["brand_id"], is_active=True).first()

        result = inspect_model_input(
            category=category,
            brand=brand,
            brand_name=data.get("brand_name", ""),
            model_name=data["model_name"],
        )
        return Response(result)
