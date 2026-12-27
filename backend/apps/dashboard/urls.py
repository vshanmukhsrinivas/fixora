from django.urls import path

from .views import (
    AdminAnalyticsView,
    CustomerDashboardView,
    SupervisorDashboardView,
    TechnicianDashboardView,
)

urlpatterns = [
    path("customer/", CustomerDashboardView.as_view(), name="customer-dashboard"),
    path("technician/", TechnicianDashboardView.as_view(), name="technician-dashboard"),
    path("supervisor/", SupervisorDashboardView.as_view(), name="supervisor-dashboard"),
    path("admin/", AdminAnalyticsView.as_view(), name="admin-analytics"),
]
