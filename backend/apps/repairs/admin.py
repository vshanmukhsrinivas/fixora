from django.contrib import admin

from .models import RepairImage, RepairIssue, RepairRequest, RepairStatusHistory


@admin.register(RepairRequest)
class RepairRequestAdmin(admin.ModelAdmin):
    list_display = ("reference_code", "customer", "status", "service_type", "scheduled_date", "assigned_technician")
    list_filter = ("status", "service_type", "scheduled_date")
    search_fields = ("reference_code", "customer__email", "device__brand_name", "device__model_name")


admin.site.register(RepairIssue)
admin.site.register(RepairImage)
admin.site.register(RepairStatusHistory)
