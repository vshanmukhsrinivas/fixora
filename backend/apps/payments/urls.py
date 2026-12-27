from django.urls import path

from .views import (
    CreatePaymentOrderView,
    InvoiceDetailView,
    InvoiceDownloadView,
    MarkPaymentFailedView,
    PaymentListView,
    RefundPaymentView,
    SandboxCheckoutSimulateView,
    VerifyPaymentView,
)

urlpatterns = [
    path("", PaymentListView.as_view(), name="payment-list"),
    path("create-order/", CreatePaymentOrderView.as_view(), name="payment-create-order"),
    path("sandbox-simulate/", SandboxCheckoutSimulateView.as_view(), name="payment-sandbox-simulate"),
    path("verify/", VerifyPaymentView.as_view(), name="payment-verify"),
    path("fail/", MarkPaymentFailedView.as_view(), name="payment-fail"),
    path("<uuid:pk>/refund/", RefundPaymentView.as_view(), name="payment-refund"),
    path("invoices/<uuid:pk>/", InvoiceDetailView.as_view(), name="invoice-detail"),
    path("invoices/<uuid:pk>/download/", InvoiceDownloadView.as_view(), name="invoice-download"),
]
