from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    ContactInquiryView,
    RepairEscalationViewSet,
    ReviewViewSet,
    SupportTicketViewSet,
)

router = DefaultRouter()
router.register("reviews", ReviewViewSet, basename="reviews")
router.register("support-tickets", SupportTicketViewSet, basename="support-tickets")
router.register("escalations", RepairEscalationViewSet, basename="escalations")

urlpatterns = [
    path("contact/", ContactInquiryView.as_view(), name="contact-inquiry"),
    path("", include(router.urls)),
]
