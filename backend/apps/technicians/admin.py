from django.contrib import admin

from .models import TechnicianProfile


@admin.register(TechnicianProfile)
class TechnicianProfileAdmin(admin.ModelAdmin):
    list_display = ("employee_code", "user", "years_experience", "is_available", "max_concurrent_jobs")
    list_filter = ("is_available",)
    search_fields = ("employee_code", "user__full_name", "user__email")
