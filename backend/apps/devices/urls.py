from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    BrandViewSet,
    DeviceCategoryViewSet,
    DeviceEstimateView,
    DeviceModelViewSet,
    DeviceTriageView,
    ServiceAreaViewSet,
    SuggestedIssueViewSet,
    TimeSlotViewSet,
    ValidateModelView,
)

router = DefaultRouter()
router.register("categories", DeviceCategoryViewSet, basename="device-categories")
router.register("brands", BrandViewSet, basename="device-brands")
router.register("models", DeviceModelViewSet, basename="device-models")
router.register("issues", SuggestedIssueViewSet, basename="suggested-issues")
router.register("service-areas", ServiceAreaViewSet, basename="service-areas")
router.register("time-slots", TimeSlotViewSet, basename="time-slots")

urlpatterns = [
    path("triage/", DeviceTriageView.as_view(), name="device-triage"),
    path("estimate/", DeviceEstimateView.as_view(), name="device-estimate"),
    path("validate-model/", ValidateModelView.as_view(), name="device-validate-model"),
    path("", include(router.urls)),
]
