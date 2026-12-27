from django.contrib import admin

from .models import Address, CustomerProfile


@admin.register(CustomerProfile)
class CustomerProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "preferred_contact_method", "alternate_phone", "created_at")
    search_fields = ("user__email", "user__full_name")


@admin.register(Address)
class AddressAdmin(admin.ModelAdmin):
    list_display = ("customer", "label", "city", "postal_code", "is_default")
    list_filter = ("city", "state", "is_default")
    search_fields = ("customer__email", "line1", "postal_code", "city")
