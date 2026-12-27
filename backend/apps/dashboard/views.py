"""Real database-backed summary and analytics endpoints for Customer, Technician, and Admin."""

from decimal import ROUND_HALF_UP, Decimal

from django.db.models import Count, Q, Sum
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User, UserRole
from apps.assignments.models import RepairAssignment
from apps.payments.models import Payment
from apps.quotations.models import Quotation
from apps.repairs.models import RepairRequest
from apps.repairs.serializers import RepairRequestListSerializer
from apps.repairs.state_machine import ACTIVE_STATUSES, TERMINAL_STATUSES, RepairStatus
from apps.reviews.models import RepairEscalation, SupportTicket
from common.permissions import IsAdminOrSupervisor, IsAdminRole, IsCustomer, IsTechnician


class CustomerDashboardView(APIView):
    """Summary metrics and recent repair activity for the logged-in customer."""

    permission_classes = [IsCustomer]

    def get(self, request):
        repairs = RepairRequest.objects.filter(customer=request.user).select_related(
            "device__category", "time_slot", "assigned_technician"
        )
        completed_statuses = {
            RepairStatus.REPAIR_COMPLETED,
            RepairStatus.READY_FOR_DELIVERY,
            RepairStatus.DELIVERED,
            RepairStatus.CLOSED,
        }
        total_repairs = repairs.count()
        completed_repairs = repairs.filter(status__in=completed_statuses).count()
        active_repairs = repairs.filter(status__in=ACTIVE_STATUSES).exclude(
            status__in=completed_statuses
        ).count()
        awaiting_quotations = Quotation.objects.filter(
            repair_request__customer=request.user,
            status__in=[
                Quotation.QuotationStatus.PENDING_APPROVAL,
                Quotation.QuotationStatus.CLARIFICATION_REQUESTED,
            ],
        ).count()

        recent = repairs.order_by("-created_at")[:5]
        return Response(
            {
                "total_repairs": total_repairs,
                "active_repairs": active_repairs,
                "completed_repairs": completed_repairs,
                "quotations_awaiting_approval": awaiting_quotations,
                "recent_repairs": RepairRequestListSerializer(recent, many=True, context={"request": request}).data,
            }
        )


class TechnicianDashboardView(APIView):
    """Workload summary and pending/active jobs for the logged-in technician."""

    permission_classes = [IsTechnician]

    def get(self, request):
        assigned = RepairRequest.objects.filter(assigned_technician=request.user).select_related(
            "customer", "device__category", "time_slot"
        )
        completed_statuses = {
            RepairStatus.REPAIR_COMPLETED,
            RepairStatus.READY_FOR_DELIVERY,
            RepairStatus.DELIVERED,
            RepairStatus.CLOSED,
        }
        pending_assignments = RepairAssignment.objects.filter(
            technician=request.user,
            status=RepairAssignment.AssignmentStatus.PENDING,
        ).count()

        return Response(
            {
                "total_assigned": assigned.count(),
                "pending_acceptance": pending_assignments,
                "active_jobs": assigned.exclude(
                    status__in=completed_statuses | TERMINAL_STATUSES
                ).count(),
                "completed_jobs": assigned.filter(status__in=completed_statuses).count(),
                "recent_jobs": RepairRequestListSerializer(
                    assigned.order_by("-updated_at")[:8],
                    many=True,
                    context={"request": request},
                ).data,
            }
        )


class SupervisorDashboardView(APIView):
    """Monitoring metrics, supervised repairs, and escalation queue for Repair Supervisors."""

    permission_classes = [IsAdminOrSupervisor]

    def get(self, request):
        user = request.user
        repairs = RepairRequest.objects.select_related(
            "customer", "device__category", "time_slot", "assigned_technician", "assigned_supervisor"
        )
        escalations = RepairEscalation.objects.select_related(
            "raised_by", "supervisor", "repair_request__device"
        )
        if user.role == UserRole.SUPERVISOR:
            repairs = repairs.filter(Q(assigned_supervisor=user) | Q(assigned_supervisor__isnull=True))
            escalations = escalations.filter(Q(supervisor=user) | Q(supervisor__isnull=True))

        completed_statuses = {
            RepairStatus.REPAIR_COMPLETED,
            RepairStatus.READY_FOR_DELIVERY,
            RepairStatus.DELIVERED,
            RepairStatus.CLOSED,
        }
        open_escs = escalations.filter(
            status__in=[RepairEscalation.EscalationStatus.OPEN, RepairEscalation.EscalationStatus.UNDER_REVIEW]
        )

        from apps.reviews.views import RepairEscalationSerializer

        return Response(
            {
                "total_supervised": repairs.count(),
                "active_supervised": repairs.filter(status__in=ACTIVE_STATUSES)
                .exclude(status__in=completed_statuses)
                .count(),
                "completed_supervised": repairs.filter(status__in=completed_statuses).count(),
                "open_escalations": open_escs.count(),
                "critical_escalations": open_escs.filter(
                    priority=RepairEscalation.EscalationPriority.CRITICAL
                ).count(),
                "unassigned_repairs": repairs.filter(assigned_technician__isnull=True)
                .exclude(status__in=TERMINAL_STATUSES)
                .count(),
                "recent_repairs": RepairRequestListSerializer(
                    repairs.order_by("-updated_at")[:15],
                    many=True,
                    context={"request": request},
                ).data,
                "escalations": RepairEscalationSerializer(
                    escalations.order_by("-created_at")[:25],
                    many=True,
                ).data,
            }
        )


class AdminAnalyticsView(APIView):
    """Real-time platform KPIs, status distribution, revenue, and operational metrics."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        total_customers = User.objects.filter(role=UserRole.CUSTOMER).count()
        total_technicians = User.objects.filter(role=UserRole.TECHNICIAN).count()
        active_technicians = User.objects.filter(role=UserRole.TECHNICIAN, is_active=True).count()

        repairs = RepairRequest.objects.all()
        total_requests = repairs.count()
        pending_requests = repairs.filter(
            status__in=[RepairStatus.REQUEST_SUBMITTED, RepairStatus.UNDER_REVIEW]
        ).count()
        completed_statuses = {
            RepairStatus.REPAIR_COMPLETED,
            RepairStatus.READY_FOR_DELIVERY,
            RepairStatus.DELIVERED,
            RepairStatus.CLOSED,
        }
        completed_repairs = repairs.filter(status__in=completed_statuses).count()
        active_repairs = repairs.filter(status__in=ACTIVE_STATUSES).exclude(
            status__in=completed_statuses
        ).count()

        completion_rate = (
            round((completed_repairs / total_requests) * 100, 1) if total_requests > 0 else 0.0
        )

        revenue_agg = Payment.objects.filter(status=Payment.PaymentStatus.SUCCESS).aggregate(
            total=Sum("amount")
        )
        refunded_agg = Payment.objects.filter(status=Payment.PaymentStatus.REFUNDED).aggregate(
            total=Sum("amount")
        )
        total_revenue = (revenue_agg["total"] or Decimal("0.00")).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        total_refunded = (refunded_agg["total"] or Decimal("0.00")).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )

        status_breakdown = list(
            repairs.values("status").annotate(count=Count("id")).order_by("-count")
        )
        category_breakdown = list(
            repairs.values("device__category__name")
            .annotate(count=Count("id"))
            .order_by("-count")
        )

        open_tickets = SupportTicket.objects.filter(
            status__in=[SupportTicket.TicketStatus.OPEN, SupportTicket.TicketStatus.IN_PROGRESS]
        ).count()
        open_escalations = RepairEscalation.objects.filter(
            status__in=[RepairEscalation.EscalationStatus.OPEN, RepairEscalation.EscalationStatus.UNDER_REVIEW]
        ).count()

        recent_requests = RepairRequest.objects.select_related(
            "customer", "device__category", "time_slot", "assigned_technician"
        ).order_by("-created_at")[:6]

        return Response(
            {
                "total_customers": total_customers,
                "total_technicians": total_technicians,
                "active_technicians": active_technicians,
                "total_requests": total_requests,
                "pending_requests": pending_requests,
                "active_repairs": active_repairs,
                "completed_repairs": completed_repairs,
                "completion_rate": completion_rate,
                "total_revenue": str(total_revenue),
                "total_refunded": str(total_refunded),
                "open_support_tickets": open_tickets,
                "open_escalations": open_escalations,
                "status_breakdown": status_breakdown,
                "category_breakdown": [
                    {"category": row["device__category__name"], "count": row["count"]}
                    for row in category_breakdown
                ],
                "recent_requests": RepairRequestListSerializer(
                    recent_requests, many=True, context={"request": request}
                ).data,
            }
        )
