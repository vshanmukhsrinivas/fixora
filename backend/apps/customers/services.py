"""Customer address and profile operations."""

from django.db import transaction

from .models import Address, CustomerProfile


def get_or_create_customer_profile(user) -> CustomerProfile:
    profile, _ = CustomerProfile.objects.get_or_create(user=user)
    return profile


@transaction.atomic
def save_customer_address(*, customer, validated_data: dict, instance: Address | None = None) -> Address:
    """Create or update an address while maintaining a single default address per customer."""
    is_default = validated_data.get("is_default", False)
    if not Address.objects.filter(customer=customer).exists():
        is_default = True
        validated_data["is_default"] = True

    if is_default:
        qs = Address.objects.filter(customer=customer)
        if instance is not None:
            qs = qs.exclude(pk=instance.pk)
        qs.update(is_default=False)

    if instance is None:
        return Address.objects.create(customer=customer, **validated_data)

    for attr, value in validated_data.items():
        setattr(instance, attr, value)
    instance.save()
    return instance
