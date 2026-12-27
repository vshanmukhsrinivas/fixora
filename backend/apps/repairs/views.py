"""API endpoints for repair bookings, status transitions, and private image access."""

import mimetypes

from django.db.models import Q
from django.http import FileResponse
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsCustomer
from common.throttling import BookingRateThrottle, UploadRateThrottle

from .models import RepairImage, RepairRequest
from .serializers import (
    CreateRepairRequestSerializer,
    RepairImageSerializer,
    RepairRequestDetailSerializer,
    RepairRequestListSerializer,
    RepairStatusTransitionSerializer,
)
from .services import attach_repair_images, create_repair_request, transition_repair_status


def _authorize_repair_access(repair: RepairRequest, user) -> None:
    """Enforce object-level authorization across roles."""
    if user.role == "ADMIN" or user.is_superuser:
        return
    if user.role == "SUPERVISOR" and (repair.assigned_supervisor_id in (user.id, None)):
        return
    if user.role == "CUSTOMER" and repair.customer_id == user.id:
        return
    if user.role == "TECHNICIAN" and repair.assigned_technician_id == user.id:
        return
    raise PermissionDenied("You do not have permission to access this repair request.")


class RepairRequestViewSet(viewsets.ModelViewSet):
    """Role-scoped repair booking CRUD, status transitions, and private image uploads."""

    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["status", "service_type", "scheduled_date"]
    search_fields = ["reference_code", "device__brand_name", "device__model_name", "customer__full_name"]
    ordering_fields = ["created_at", "scheduled_date", "status"]

    def get_permissions(self):
        if self.action == "create":
            return [IsCustomer()]
        return [IsAuthenticated()]

    def get_throttles(self):
        if self.action == "create":
            return [BookingRateThrottle()]
        if self.action == "upload_images":
            return [UploadRateThrottle()]
        return super().get_throttles()

    def get_queryset(self):
        user = self.request.user
        base = RepairRequest.objects.select_related(
            "customer",
            "device__category",
            "device__brand",
            "device__device_model",
            "time_slot",
            "assigned_technician",
            "assigned_technician__technician_profile",
            "assigned_supervisor",
        ).prefetch_related("issues", "images", "status_history__changed_by", "quotations", "escalations__raised_by")

        if user.role == "ADMIN" or user.is_superuser:
            return base
        if user.role == "SUPERVISOR":
            return base.filter(Q(assigned_supervisor=user) | Q(assigned_supervisor__isnull=True))
        if user.role == "TECHNICIAN":
            return base.filter(assigned_technician=user)
        return base.filter(customer=user)

    def get_serializer_class(self):
        if self.action == "create":
            return CreateRepairRequestSerializer
        if self.action == "retrieve":
            return RepairRequestDetailSerializer
        return RepairRequestListSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        repair = create_repair_request(
            customer=request.user,
            validated_data=serializer.validated_data,
        )
        detail = RepairRequestDetailSerializer(repair, context={"request": request})
        return Response(detail.data, status=status.HTTP_201_CREATED)

    @action(
        detail=True,
        methods=["post"],
        url_path="images",
        parser_classes=[MultiPartParser, FormParser],
    )
    def upload_images(self, request, pk=None):
        repair = self.get_object()
        files = request.FILES.getlist("images") or request.FILES.getlist("image")
        if not files:
            return Response(
                {"detail": "Provide one or more image files under the 'images' field."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        caption = request.data.get("caption", "")
        created = attach_repair_images(repair=repair, user=request.user, files=files, caption=caption)
        return Response(
            RepairImageSerializer(created, many=True, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"], url_path="transition")
    def transition(self, request, pk=None):
        repair = self.get_object()
        serializer = RepairStatusTransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = transition_repair_status(
            repair_id=repair.id,
            actor=request.user,
            target_status=serializer.validated_data["status"],
            note=serializer.validated_data.get("note", ""),
        )
        return Response(
            RepairRequestDetailSerializer(updated, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )


class PrivateRepairImageFileView(APIView):
    """Serve private repair images only to authorized users (owner, assigned technician, admin)."""

    permission_classes = [IsAuthenticated]

    def get(self, request, repair_id, image_id):
        repair = generics.get_object_or_404(RepairRequest, pk=repair_id)
        _authorize_repair_access(repair, request.user)
        img = generics.get_object_or_404(RepairImage, pk=image_id, repair_request=repair)
        content_type = img.content_type or mimetypes.guess_type(img.image.name)[0] or "application/octet-stream"
        return FileResponse(img.image.open("rb"), content_type=content_type)
