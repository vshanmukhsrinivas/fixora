"""Serializers and views for reviews, support tickets, and contact inquiries."""

import secrets

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import UserRole
from apps.notifications.services import create_notification
from apps.repairs.models import RepairRequest, RepairStatusHistory
from apps.repairs.state_machine import RepairStatus
from common.exceptions import BusinessRuleViolation
from common.permissions import IsAdminOrSupervisor, IsAdminRole, IsCustomer
from common.throttling import ContactRateThrottle, SupportReviewRateThrottle
from common.validators import validate_phone_number

from .models import ContactInquiry, RepairEscalation, Review, SupportTicket

REVIEWABLE_STATUSES = {
    RepairStatus.REPAIR_COMPLETED,
    RepairStatus.READY_FOR_DELIVERY,
    RepairStatus.DELIVERED,
    RepairStatus.CLOSED,
}


class ReviewSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.full_name", read_only=True)
    technician_name = serializers.CharField(source="technician.full_name", read_only=True, default=None)
    repair_reference = serializers.CharField(source="repair_request.reference_code", read_only=True)
    device_name = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = [
            "id",
            "repair_request",
            "repair_reference",
            "device_name",
            "customer",
            "customer_name",
            "technician",
            "technician_name",
            "rating",
            "technician_rating",
            "comment",
            "technician_comment",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "customer", "technician", "created_at", "updated_at"]

    def get_device_name(self, obj) -> str:
        return f"{obj.repair_request.device.brand_name} {obj.repair_request.device.model_name}"


class ReviewViewSet(viewsets.ModelViewSet):
    http_method_names = ["get", "post", "patch", "head", "options"]
    serializer_class = ReviewSerializer
    filterset_fields = ["rating", "technician_rating", "technician", "repair_request"]

    def get_throttles(self):
        if self.action in ("create", "partial_update"):
            return [SupportReviewRateThrottle()]
        return super().get_throttles()

    def get_permissions(self):
        if self.action == "list":
            return [AllowAny()]
        if self.action in ("create", "partial_update"):
            return [IsCustomer()]
        return [IsAuthenticated()]

    def get_queryset(self):
        qs = Review.objects.select_related("customer", "technician", "repair_request__device")
        user = self.request.user
        if not user.is_authenticated:
            return qs
        if user.role in ("ADMIN", "SUPERVISOR") or user.is_superuser:
            return qs
        if self.action == "list" and self.request.query_params.get("public") == "true":
            return qs
        if user.role == "TECHNICIAN":
            return qs.filter(technician=user)
        return qs.filter(customer=user)

    @transaction.atomic
    def perform_create(self, serializer):
        repair: RepairRequest = serializer.validated_data["repair_request"]
        if repair.customer_id != self.request.user.id:
            raise PermissionDenied("You can only review your own repair requests.")
        if repair.status not in REVIEWABLE_STATUSES:
            raise BusinessRuleViolation("You can only review a completed or delivered repair.")
        if Review.objects.filter(repair_request=repair).exists():
            raise ValidationError({"repair_request": "A review already exists for this repair."})
        tech_rating = serializer.validated_data.get("technician_rating")
        if repair.assigned_technician and tech_rating is None:
            tech_rating = serializer.validated_data["rating"]
        serializer.save(
            customer=self.request.user,
            technician=repair.assigned_technician,
            technician_rating=tech_rating,
        )

    def perform_update(self, serializer):
        if serializer.instance.customer_id != self.request.user.id:
            raise PermissionDenied("You can only edit your own review.")
        serializer.save()


class SupportTicketSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.full_name", read_only=True)
    customer_email = serializers.EmailField(source="customer.email", read_only=True)
    repair_reference = serializers.CharField(
        source="repair_request.reference_code",
        read_only=True,
        default=None,
    )

    class Meta:
        model = SupportTicket
        fields = [
            "id",
            "ticket_code",
            "customer",
            "customer_name",
            "customer_email",
            "repair_request",
            "repair_reference",
            "category",
            "subject",
            "description",
            "status",
            "admin_response",
            "resolved_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "ticket_code",
            "customer",
            "status",
            "admin_response",
            "resolved_at",
            "created_at",
            "updated_at",
        ]


class AdminUpdateTicketSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=SupportTicket.TicketStatus.choices)
    admin_response = serializers.CharField(required=False, allow_blank=True, default="")


class SupportTicketViewSet(viewsets.ModelViewSet):
    http_method_names = ["get", "post", "patch", "head", "options"]
    serializer_class = SupportTicketSerializer
    filterset_fields = ["status", "category"]
    search_fields = ["ticket_code", "subject", "customer__email"]

    def get_throttles(self):
        if self.action == "create":
            return [SupportReviewRateThrottle()]
        return super().get_throttles()

    def get_permissions(self):
        if self.action == "create":
            return [IsCustomer()]
        if self.action == "respond":
            return [IsAdminRole()]
        return [IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        qs = SupportTicket.objects.select_related("customer", "repair_request")
        if user.role == "ADMIN" or user.is_superuser:
            return qs
        return qs.filter(customer=user)

    def perform_create(self, serializer):
        repair = serializer.validated_data.get("repair_request")
        if repair and repair.customer_id != self.request.user.id:
            raise PermissionDenied("You cannot link another customer's repair to your support ticket.")
        code = f"TKT-{timezone.now().year}-{secrets.token_hex(3).upper()}"
        serializer.save(customer=self.request.user, ticket_code=code)

    @action(detail=True, methods=["post"], url_path="respond")
    def respond(self, request, pk=None):
        ticket = self.get_object()
        serializer = AdminUpdateTicketSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_status = serializer.validated_data["status"]
        ticket.status = new_status
        ticket.admin_response = serializer.validated_data.get("admin_response", "").strip()
        if new_status in (SupportTicket.TicketStatus.RESOLVED, SupportTicket.TicketStatus.CLOSED):
            ticket.resolved_by = request.user
            ticket.resolved_at = timezone.now()
        ticket.save()

        create_notification(
            user=ticket.customer,
            repair_request=ticket.repair_request,
            event_type="SUPPORT_TICKET_UPDATED",
            title=f"Support Ticket {ticket.ticket_code} Updated",
            message=f"Status: {ticket.status}. {ticket.admin_response}".strip(),
            idempotency_key=f"ticket:{ticket.id}:{ticket.status}:{int(ticket.updated_at.timestamp())}",
        )
        return Response(SupportTicketSerializer(ticket).data)


class ContactInquirySerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactInquiry
        fields = ["id", "name", "email", "phone", "subject", "message", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate_phone(self, value: str) -> str:
        return validate_phone_number(value, required=False)

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Name must be at least 2 characters.")
        return cleaned

    def validate_message(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 10:
            raise serializers.ValidationError("Message must be at least 10 characters.")
        return cleaned


class ContactInquiryView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ContactRateThrottle]

    def post(self, request):
        serializer = ContactInquirySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        inquiry = serializer.save()
        return Response(ContactInquirySerializer(inquiry).data, status=status.HTTP_201_CREATED)


class RepairEscalationSerializer(serializers.ModelSerializer):
    raised_by_name = serializers.CharField(source="raised_by.full_name", read_only=True)
    supervisor_name = serializers.CharField(source="supervisor.full_name", read_only=True, default=None)
    repair_reference = serializers.CharField(source="repair_request.reference_code", read_only=True)
    device_name = serializers.SerializerMethodField()

    class Meta:
        model = RepairEscalation
        fields = [
            "id",
            "escalation_code",
            "repair_request",
            "repair_reference",
            "device_name",
            "raised_by",
            "raised_by_name",
            "raised_by_role",
            "supervisor",
            "supervisor_name",
            "category",
            "priority",
            "subject",
            "description",
            "status",
            "supervisor_notes",
            "resolved_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "escalation_code",
            "raised_by",
            "raised_by_role",
            "supervisor",
            "status",
            "supervisor_notes",
            "resolved_at",
            "created_at",
            "updated_at",
        ]

    def get_device_name(self, obj) -> str:
        return f"{obj.repair_request.device.brand_name} {obj.repair_request.device.model_name}"


class SupervisorUpdateEscalationSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=RepairEscalation.EscalationStatus.choices)
    supervisor_notes = serializers.CharField(required=False, allow_blank=True, default="")


class RepairEscalationViewSet(viewsets.ModelViewSet):
    """Customer and Technician escalation channel to the repair's Supervisor."""

    http_method_names = ["get", "post", "head", "options"]
    serializer_class = RepairEscalationSerializer
    filterset_fields = ["status", "priority", "category", "repair_request", "raised_by_role"]
    search_fields = ["escalation_code", "subject", "repair_request__reference_code"]

    def get_throttles(self):
        if self.action == "create":
            return [SupportReviewRateThrottle()]
        return super().get_throttles()

    def get_permissions(self):
        if self.action == "respond":
            return [IsAdminOrSupervisor()]
        return [IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        qs = RepairEscalation.objects.select_related(
            "raised_by", "supervisor", "repair_request__device"
        )
        if user.role == "ADMIN" or user.is_superuser:
            return qs
        if user.role == "SUPERVISOR":
            return qs.filter(Q(supervisor=user) | Q(supervisor__isnull=True))
        if user.role == "TECHNICIAN":
            return qs.filter(Q(repair_request__assigned_technician=user) | Q(raised_by=user))
        return qs.filter(Q(repair_request__customer=user) | Q(raised_by=user))

    @transaction.atomic
    def perform_create(self, serializer):
        user = self.request.user
        repair: RepairRequest = serializer.validated_data["repair_request"]

        if user.role == UserRole.CUSTOMER and repair.customer_id != user.id:
            raise PermissionDenied("You can only escalate your own repair requests.")
        if user.role == UserRole.TECHNICIAN and repair.assigned_technician_id != user.id:
            raise PermissionDenied("You can only escalate repairs assigned to you.")
        if user.role not in (UserRole.CUSTOMER, UserRole.TECHNICIAN, UserRole.SUPERVISOR, UserRole.ADMIN) and not user.is_superuser:
            raise PermissionDenied("Unauthorized role for escalation.")

        supervisor = repair.assigned_supervisor
        if not supervisor:
            from apps.assignments.services import auto_assign_supervisor

            supervisor = auto_assign_supervisor(repair)

        code = f"ESC-{timezone.now().year}-{secrets.token_hex(3).upper()}"
        escalation = serializer.save(
            escalation_code=code,
            raised_by=user,
            raised_by_role=user.role,
            supervisor=supervisor,
        )

        RepairStatusHistory.objects.create(
            repair_request=repair,
            from_status=repair.status,
            to_status=repair.status,
            changed_by=user,
            note=f"Issue escalated to Supervisor ({escalation.escalation_code}): {escalation.subject}",
        )

        if supervisor:
            create_notification(
                user=supervisor,
                repair_request=repair,
                event_type="REPAIR_ESCALATED",
                title=f"Escalation {escalation.escalation_code} ({escalation.priority}): {repair.reference_code}",
                message=f"{user.full_name} ({user.role}) escalated: {escalation.subject}",
                idempotency_key=f"escalation:{escalation.id}:created",
            )

    @action(detail=True, methods=["post"], url_path="respond")
    def respond(self, request, pk=None):
        escalation = self.get_object()
        serializer = SupervisorUpdateEscalationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        new_status = serializer.validated_data["status"]
        escalation.status = new_status
        escalation.supervisor_notes = serializer.validated_data.get("supervisor_notes", "").strip()
        if new_status == RepairEscalation.EscalationStatus.RESOLVED:
            escalation.resolved_by = request.user
            escalation.resolved_at = timezone.now()
        escalation.save()

        RepairStatusHistory.objects.create(
            repair_request=escalation.repair_request,
            from_status=escalation.repair_request.status,
            to_status=escalation.repair_request.status,
            changed_by=request.user,
            note=f"Supervisor updated escalation {escalation.escalation_code} to {new_status}. {escalation.supervisor_notes}".strip(),
        )

        create_notification(
            user=escalation.raised_by,
            repair_request=escalation.repair_request,
            event_type="ESCALATION_UPDATED",
            title=f"Escalation {escalation.escalation_code} {new_status.replace('_', ' ').title()}",
            message=escalation.supervisor_notes or f"Your supervisor updated status to {new_status}.",
            idempotency_key=f"escalation:{escalation.id}:{new_status}:{int(escalation.updated_at.timestamp())}",
        )
        return Response(RepairEscalationSerializer(escalation).data)
