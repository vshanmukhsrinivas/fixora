"""Device categories, brands, models, suggested issues, service coverage, and customer devices."""

from decimal import Decimal

from django.conf import settings
from django.db import models

from common.models import TimeStampedModel


class DeviceCategory(TimeStampedModel):
    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=120, unique=True)
    description = models.TextField(blank=True, default="")
    icon_name = models.CharField(max_length=50, default="smartphone")
    supports_onsite = models.BooleanField(default=False)
    starting_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["display_order", "name"]
        verbose_name_plural = "Device Categories"

    def __str__(self) -> str:
        return self.name


class Brand(TimeStampedModel):
    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=120, unique=True)
    logo_url = models.URLField(blank=True, default="")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class DeviceModel(TimeStampedModel):
    category = models.ForeignKey(DeviceCategory, on_delete=models.CASCADE, related_name="models")
    brand = models.ForeignKey(Brand, on_delete=models.CASCADE, related_name="models")
    name = models.CharField(max_length=150)
    model_code = models.CharField(max_length=80, blank=True, default="")
    launch_date = models.DateField(null=True, blank=True, db_index=True)
    tier_multiplier = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal("1.00"))
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["brand__name", "-launch_date", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["category", "brand", "name"],
                name="unique_device_model_per_category_brand",
            )
        ]

    def __str__(self) -> str:
        return f"{self.brand.name} {self.name} ({self.category.name})"


class SuggestedIssue(TimeStampedModel):
    """Common repair issues and costing parameters per device category."""

    category = models.ForeignKey(
        DeviceCategory,
        on_delete=models.CASCADE,
        related_name="suggested_issues",
    )
    title = models.CharField(max_length=160)
    symptom_code = models.CharField(max_length=40, blank=True, default="", db_index=True)
    description = models.TextField(blank=True, default="")
    base_part_cost = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("500.00"))
    base_labour_cost = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("300.00"))
    estimated_starting_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
    )
    is_popular = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["-is_popular", "title"]
        constraints = [
            models.UniqueConstraint(
                fields=["category", "title"],
                name="unique_issue_title_per_category",
            )
        ]

    def __str__(self) -> str:
        return f"{self.category.name}: {self.title}"


class ServiceArea(TimeStampedModel):
    """Supported postal codes / service zones and service type availability."""

    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100)
    postal_code = models.CharField(max_length=20, unique=True, db_index=True)
    is_doorstep_supported = models.BooleanField(default=True)
    is_onsite_supported = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["city", "postal_code"]

    def __str__(self) -> str:
        return f"{self.city} - {self.postal_code}"


class TimeSlot(TimeStampedModel):
    """Configurable appointment windows for pickups and walk-ins."""

    label = models.CharField(max_length=80, unique=True)
    start_time = models.TimeField()
    end_time = models.TimeField()
    max_bookings_per_day = models.PositiveIntegerField(default=10)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["start_time"]

    def __str__(self) -> str:
        return self.label


class CustomerDevice(TimeStampedModel):
    """Specific device instance owned by a customer for a repair booking."""

    class WarrantyStatus(models.TextChoices):
        UNKNOWN = "UNKNOWN", "Unknown"
        IN_WARRANTY = "IN_WARRANTY", "In Warranty"
        OUT_OF_WARRANTY = "OUT_OF_WARRANTY", "Out of Warranty"

    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="devices",
    )
    category = models.ForeignKey(DeviceCategory, on_delete=models.PROTECT, related_name="customer_devices")
    brand = models.ForeignKey(Brand, on_delete=models.PROTECT, null=True, blank=True, related_name="customer_devices")
    device_model = models.ForeignKey(
        DeviceModel,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="customer_devices",
    )
    brand_name = models.CharField(max_length=100)
    model_name = models.CharField(max_length=150)
    is_model_verified = models.BooleanField(default=True)
    approximate_age = models.CharField(max_length=50, blank=True, default="")
    warranty_status = models.CharField(
        max_length=25,
        choices=WarrantyStatus.choices,
        default=WarrantyStatus.UNKNOWN,
    )
    serial_number = models.CharField(max_length=100, blank=True, default="")

    def __str__(self) -> str:
        return f"{self.brand_name} {self.model_name} ({self.customer.email})"
