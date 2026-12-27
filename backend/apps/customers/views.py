"""Customer profile and address endpoints."""

from rest_framework import generics, viewsets
from rest_framework.permissions import IsAuthenticated

from common.permissions import IsCustomer
from common.throttling import ProfileRateThrottle

from .models import Address
from .serializers import AddressSerializer, CustomerProfileSerializer
from .services import get_or_create_customer_profile, save_customer_address


class CustomerProfileView(generics.RetrieveUpdateAPIView):
    """Retrieve or update the logged-in customer's profile."""

    permission_classes = [IsAuthenticated]
    serializer_class = CustomerProfileSerializer
    throttle_classes = [ProfileRateThrottle]

    def get_object(self):
        return get_or_create_customer_profile(self.request.user)


class AddressViewSet(viewsets.ModelViewSet):
    """CRUD for customer's own saved addresses."""

    permission_classes = [IsCustomer]
    serializer_class = AddressSerializer
    throttle_classes = [ProfileRateThrottle]

    def get_queryset(self):
        return Address.objects.filter(customer=self.request.user)

    def perform_create(self, serializer):
        serializer.instance = save_customer_address(
            customer=self.request.user,
            validated_data=serializer.validated_data,
        )

    def perform_update(self, serializer):
        serializer.instance = save_customer_address(
            customer=self.request.user,
            validated_data=serializer.validated_data,
            instance=serializer.instance,
        )
