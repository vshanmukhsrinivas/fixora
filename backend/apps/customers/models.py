"""Customer profile and saved pickup/service addresses."""

from django.conf import settings
from django.db import models

from common.models import TimeStampedModel


class CustomerProfile(TimeStampedModel):
    """Extended customer metadata."""

    class ContactMethod(models.TextChoices):
        EMAIL = "EMAIL", "Email"
        PHONE = "PHONE", "Phone"
        WHATSAPP = "WHATSAPP", "WhatsApp"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="customer_profile",
    )
    preferred_contact_method = models.CharField(
        max_length=20,
        choices=ContactMethod.choices,
        default=ContactMethod.EMAIL,
    )
    alternate_phone = models.CharField(max_length=20, blank=True, default="")

    def __str__(self) -> str:
        return f"CustomerProfile<{self.user.email}>"


class Address(TimeStampedModel):
    """Saved pickup and doorstep service address owned by a customer."""

    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="addresses",
    )
    label = models.CharField(max_length=50, default="Home")
    recipient_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20)
    line1 = models.CharField(max_length=255)
    line2 = models.CharField(max_length=255, blank=True, default="")
    landmark = models.CharField(max_length=120, blank=True, default="")
    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100)
    postal_code = models.CharField(max_length=20, db_index=True)
    is_default = models.BooleanField(default=False)

    class Meta:
        ordering = ["-is_default", "-created_at"]
        verbose_name_plural = "Addresses"

    def __str__(self) -> str:
        return f"{self.label}: {self.line1}, {self.city} ({self.postal_code})"
