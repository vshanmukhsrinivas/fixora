"""Timeline tracking endpoint combining status history and milestone progress."""

from rest_framework import generics
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.repairs.models import RepairRequest
from apps.repairs.serializers import RepairStatusHistorySerializer
from apps.repairs.state_machine import RepairStatus
from apps.repairs.views import _authorize_repair_access

MILESTONE_SEQUENCE = [
    (RepairStatus.REQUEST_SUBMITTED, "Request Submitted"),
    (RepairStatus.TECHNICIAN_ASSIGNED, "Technician Assigned"),
    (RepairStatus.DEVICE_RECEIVED, "Device Received"),
    (RepairStatus.DIAGNOSIS_IN_PROGRESS, "Diagnosis Completed"),
    (RepairStatus.CUSTOMER_APPROVAL_PENDING, "Quotation Approval"),
    (RepairStatus.REPAIR_IN_PROGRESS, "Repair In Progress"),
    (RepairStatus.QUALITY_CHECK, "Quality Check"),
    (RepairStatus.REPAIR_COMPLETED, "Repair Completed"),
    (RepairStatus.DELIVERED, "Delivered"),
]


class RepairTrackingView(APIView):
    """Return full status history and ordered progress milestones for a repair."""

    permission_classes = [IsAuthenticated]

    def get(self, request, repair_id):
        repair = generics.get_object_or_404(
            RepairRequest.objects.prefetch_related("status_history__changed_by"),
            pk=repair_id,
        )
        _authorize_repair_access(repair, request.user)
        history = list(repair.status_history.all())
        reached = {entry.to_status: entry.created_at for entry in history}

        milestones = [
            {
                "status": code,
                "label": label,
                "completed": code in reached,
                "timestamp": reached.get(code),
                "is_current": repair.status == code,
            }
            for code, label in MILESTONE_SEQUENCE
        ]
        return Response(
            {
                "reference_code": repair.reference_code,
                "current_status": repair.status,
                "milestones": milestones,
                "history": RepairStatusHistorySerializer(history, many=True).data,
            }
        )
