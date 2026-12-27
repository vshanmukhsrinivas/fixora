from django.contrib import admin

from .models import ContactInquiry, RepairEscalation, Review, SupportTicket

admin.site.register(Review)
admin.site.register(SupportTicket)
admin.site.register(RepairEscalation)
admin.site.register(ContactInquiry)
