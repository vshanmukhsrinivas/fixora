"""Technician management (admin) and technician self-service endpoints."""

from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from common.permissions import IsAdminOrSupervisor, IsAdminRole, IsTechnician

from .models import TechnicianProfile
from .serializers import (
    AdminCreateTechnicianSerializer,
    AdminUpdateTechnicianSerializer,
    TechnicianProfileSerializer,
)
from .services import create_technician, deactivate_technician, update_technician


class TechnicianViewSet(viewsets.ModelViewSet):
    """Admin CRUD for technicians plus technician self/jobs endpoints."""

    queryset = TechnicianProfile.objects.select_related("user").prefetch_related(
        "skills", "service_areas"
    )
    filterset_fields = ["is_available", "user__is_active"]
    search_fields = ["user__full_name", "user__email", "employee_code"]

    def get_permissions(self):
        if self.action in ("me", "jobs"):
            return [IsTechnician()]
        if self.action in ("list", "retrieve"):
            return [IsAdminOrSupervisor()]
        return [IsAdminRole()]

    def get_serializer_class(self):
        if self.action == "create":
            return AdminCreateTechnicianSerializer
        if self.action in ("update", "partial_update"):
            return AdminUpdateTechnicianSerializer
        return TechnicianProfileSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        data["skill_ids"] = [c.id for c in data.get("skill_ids", [])]
        data["service_area_ids"] = [a.id for a in data.get("service_area_ids", [])]
        profile = create_technician(**data)
        return Response(
            TechnicianProfileSerializer(profile).data,
            status=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        if "skill_ids" in data:
            data["skill_ids"] = [c.id for c in data["skill_ids"]]
        if "service_area_ids" in data:
            data["service_area_ids"] = [a.id for a in data["service_area_ids"]]
        profile = update_technician(instance, data)
        return Response(TechnicianProfileSerializer(profile).data)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, pk=None):
        profile = self.get_object()
        deactivate_technician(profile)
        return Response(TechnicianProfileSerializer(profile).data)

    @action(detail=False, methods=["get", "patch"])
    def me(self, request):
        profile = generics.get_object_or_404(
            TechnicianProfile.objects.select_related("user").prefetch_related("skills", "service_areas"),
            user=request.user,
        )
        if request.method == "PATCH":
            if "is_available" in request.data and isinstance(request.data["is_available"], bool):
                profile.is_available = request.data["is_available"]
            if "bio" in request.data:
                profile.bio = str(request.data["bio"])
            profile.save(update_fields=["is_available", "bio", "updated_at"])
        return Response(TechnicianProfileSerializer(profile).data)

    @action(detail=False, methods=["get"])
    def jobs(self, request):
        """Return repair requests assigned to the authenticated technician."""
        from apps.repairs.models import RepairRequest
        from apps.repairs.serializers import RepairRequestListSerializer

        qs = (
            RepairRequest.objects.filter(assigned_technician=request.user)
            .select_related("customer", "device__category", "time_slot", "assigned_technician")
            .order_by("-created_at")
        )
        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)

        page = self.paginate_queryset(qs)
        if page is not None:
            serializer = RepairRequestListSerializer(page, many=True, context={"request": request})
            return self.get_paginated_response(serializer.data)
        serializer = RepairRequestListSerializer(qs, many=True, context={"request": request})
        return Response(serializer.data)
