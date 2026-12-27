from django.contrib import admin

from .models import (
    Brand,
    CustomerDevice,
    DeviceCategory,
    DeviceModel,
    ServiceArea,
    SuggestedIssue,
    TimeSlot,
)

admin.site.register(DeviceCategory)
admin.site.register(Brand)
admin.site.register(DeviceModel)
admin.site.register(SuggestedIssue)
admin.site.register(ServiceArea)
admin.site.register(TimeSlot)
admin.site.register(CustomerDevice)
