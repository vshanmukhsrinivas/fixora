from django.urls import path

from .views import QuotationActionView, RepairQuotationsView

urlpatterns = [
    path("repairs/<uuid:repair_id>/", RepairQuotationsView.as_view(), name="repair-quotations"),
    path("<uuid:pk>/approve/", QuotationActionView.as_view(action_type="APPROVE"), name="quotation-approve"),
    path("<uuid:pk>/reject/", QuotationActionView.as_view(action_type="REJECT"), name="quotation-reject"),
    path(
        "<uuid:pk>/clarify/",
        QuotationActionView.as_view(action_type="CLARIFY"),
        name="quotation-clarify",
    ),
]
