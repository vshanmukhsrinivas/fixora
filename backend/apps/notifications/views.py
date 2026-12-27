"""Serializers and views for user notifications."""

from django.utils import timezone
from rest_framework import generics, serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Notification, NotificationDelivery


class NotificationDeliverySerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationDelivery
        fields = [
            "id",
            "channel",
            "recipient",
            "status",
            "provider",
            "provider_message_id",
            "message_preview",
            "created_at",
        ]


class NotificationSerializer(serializers.ModelSerializer):
    repair_reference = serializers.CharField(
        source="repair_request.reference_code",
        read_only=True,
        default=None,
    )
    deliveries = NotificationDeliverySerializer(many=True, read_only=True)

    class Meta:
        model = Notification
        fields = [
            "id",
            "repair_request",
            "repair_reference",
            "event_type",
            "title",
            "message",
            "is_read",
            "read_at",
            "deliveries",
            "created_at",
        ]


class NotificationListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer
    filterset_fields = ["is_read", "event_type", "repair_request"]

    def get_queryset(self):
        return (
            Notification.objects.filter(user=self.request.user)
            .select_related("repair_request")
            .prefetch_related("deliveries")
        )

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        unread_count = Notification.objects.filter(user=request.user, is_read=False).count()
        if isinstance(response.data, dict):
            response.data["unread_count"] = unread_count
        return response


class MarkNotificationReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        notif = generics.get_object_or_404(Notification, pk=pk, user=request.user)
        if not notif.is_read:
            notif.is_read = True
            notif.read_at = timezone.now()
            notif.save(update_fields=["is_read", "read_at", "updated_at"])
        return Response(NotificationSerializer(notif).data)


class MarkAllNotificationsReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        updated = Notification.objects.filter(user=request.user, is_read=False).update(
            is_read=True,
            read_at=timezone.now(),
        )
        return Response({"marked_read": updated}, status=status.HTTP_200_OK)
