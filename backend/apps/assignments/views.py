"""Serializers and views for technician job assignments."""

from django.utils import timezone
from rest_framework import generics, serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsAdminOrSupervisor, IsTechnician

from .models import RepairAssignment
from .services import assign_technician, respond_to_assignment


class RepairAssignmentSerializer(serializers.ModelSerializer):
    technician_name = serializers.CharField(source="technician.full_name", read_only=True)
    assigned_by_name = serializers.CharField(source="assigned_by.full_name", read_only=True, default="System")
    repair_reference = serializers.CharField(source="repair_request.reference_code", read_only=True)
    estimated_completion_date = serializers.DateField(
        source="repair_request.estimated_completion_date",
        read_only=True,
        default=None,
    )

    class Meta:
        model = RepairAssignment
        fields = [
            "id",
            "repair_request",
            "repair_reference",
            "technician",
            "technician_name",
            "assigned_by_name",
            "status",
            "note",
            "estimated_completion_date",
            "responded_at",
            "created_at",
        ]


class AssignTechnicianInputSerializer(serializers.Serializer):
    technician_id = serializers.UUIDField()
    note = serializers.CharField(required=False, allow_blank=True, default="")


class AssignmentResponseInputSerializer(serializers.Serializer):
    accept = serializers.BooleanField()
    note = serializers.CharField(required=False, allow_blank=True, default="")
    estimated_completion_date = serializers.DateField(required=False, allow_null=True, default=None)

    def validate_estimated_completion_date(self, value):
        if value is not None and value < timezone.localdate():
            raise serializers.ValidationError("Estimated completion date cannot be in the past.")
        return value


class AssignTechnicianView(APIView):
    """Admin or Supervisor endpoint to assign or reassign a technician to a repair."""

    permission_classes = [IsAdminOrSupervisor]

    def post(self, request, repair_id):
        serializer = AssignTechnicianInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        assignment = assign_technician(
            repair_id=repair_id,
            technician_user_id=serializer.validated_data["technician_id"],
            admin_user=request.user,
            note=serializer.validated_data.get("note", ""),
        )
        return Response(RepairAssignmentSerializer(assignment).data, status=status.HTTP_201_CREATED)


class AssignmentRespondView(APIView):
    """Technician endpoint to accept or reject a pending assignment."""

    permission_classes = [IsTechnician]

    def post(self, request, assignment_id):
        serializer = AssignmentResponseInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        assignment = respond_to_assignment(
            assignment_id=assignment_id,
            technician_user=request.user,
            accept=serializer.validated_data["accept"],
            note=serializer.validated_data.get("note", ""),
            estimated_completion_date=serializer.validated_data.get("estimated_completion_date"),
        )
        return Response(RepairAssignmentSerializer(assignment).data)


class RepairAssignmentListView(generics.ListAPIView):
    """List assignments for a specific repair (Admin/Supervisor) or for the logged-in technician."""

    permission_classes = [IsAuthenticated]
    serializer_class = RepairAssignmentSerializer

    def get_queryset(self):
        user = self.request.user
        qs = RepairAssignment.objects.select_related("repair_request", "technician", "assigned_by")
        repair_id = self.request.query_params.get("repair_request")
        if user.role in ("ADMIN", "SUPERVISOR") or user.is_superuser:
            return qs.filter(repair_request_id=repair_id) if repair_id else qs
        if user.role == "TECHNICIAN":
            qs = qs.filter(technician=user)
            return qs.filter(repair_request_id=repair_id) if repair_id else qs
        return qs.filter(repair_request__customer=user)
