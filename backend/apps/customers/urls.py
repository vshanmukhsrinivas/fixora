from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import AddressViewSet, CustomerProfileView

router = DefaultRouter()
router.register("addresses", AddressViewSet, basename="customer-addresses")

urlpatterns = [
    path("profile/", CustomerProfileView.as_view(), name="customer-profile"),
    path("", include(router.urls)),
]
