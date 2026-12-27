"""Versioned URL routing for Fixora (/api/v1/) + OpenAPI documentation + health check."""

from django.contrib import admin
from django.db import connection
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.dashboard.views import AdminAnalyticsView


class HealthCheckView(APIView):
    """Lightweight readiness probe verifying database connectivity."""

    permission_classes = [AllowAny]

    def get(self, request):
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        return Response({"status": "ok", "service": "fixora-api"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/health/", HealthCheckView.as_view(), name="health-check"),
    # OpenAPI / Swagger
    path("api/v1/schema/", SpectacularAPIView.as_view(), name="api-schema"),
    path("api/v1/docs/", SpectacularSwaggerView.as_view(url_name="api-schema"), name="api-docs"),
    path("api/v1/redoc/", SpectacularRedocView.as_view(url_name="api-schema"), name="api-redoc"),
    # Domain endpoints
    path("api/v1/auth/", include("apps.accounts.urls")),
    path("api/v1/customers/", include("apps.customers.urls")),
    path("api/v1/technicians/", include("apps.technicians.urls")),
    path("api/v1/devices/", include("apps.devices.urls")),
    path("api/v1/repairs/", include("apps.repairs.urls")),
    path("api/v1/assignments/", include("apps.assignments.urls")),
    path("api/v1/diagnosis/", include("apps.diagnosis.urls")),
    path("api/v1/quotations/", include("apps.quotations.urls")),
    path("api/v1/payments/", include("apps.payments.urls")),
    path("api/v1/tracking/", include("apps.tracking.urls")),
    path("api/v1/notifications/", include("apps.notifications.urls")),
    path("api/v1/feedback/", include("apps.reviews.urls")),
    path("api/v1/dashboard/", include("apps.dashboard.urls")),
    path("api/v1/chatbot/", include("apps.chatbot.urls")),
    # Spec alias for /api/v1/admin/analytics/
    path("api/v1/admin/analytics/", AdminAnalyticsView.as_view(), name="admin-analytics-alias"),
]
