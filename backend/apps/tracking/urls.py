from django.urls import path

from .views import RepairTrackingView

urlpatterns = [
    path("repairs/<uuid:repair_id>/", RepairTrackingView.as_view(), name="repair-tracking"),
]
