"""Serializers and views for payments, signature verification, refunds, and invoice downloads."""

import html

from django.conf import settings
from django.http import HttpResponse
from rest_framework import generics, serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsAdminRole, IsCustomer
from common.throttling import PaymentRateThrottle

from .models import Invoice, Payment
from .services import (
    compute_razorpay_signature,
    create_payment_order,
    mark_payment_failed,
    refund_payment,
    verify_payment_signature,
)


class InvoiceSerializer(serializers.ModelSerializer):
    repair_reference = serializers.CharField(source="repair_request.reference_code", read_only=True)
    payment_status = serializers.CharField(source="payment.status", read_only=True)
    payment_method = serializers.CharField(source="payment.method", read_only=True)
    gateway_payment_id = serializers.CharField(source="payment.gateway_payment_id", read_only=True)

    class Meta:
        model = Invoice
        fields = [
            "id",
            "invoice_number",
            "payment",
            "repair_request",
            "repair_reference",
            "customer_name",
            "customer_email",
            "billing_address",
            "line_items",
            "subtotal",
            "tax_amount",
            "total_amount",
            "payment_status",
            "payment_method",
            "gateway_payment_id",
            "issued_at",
        ]


class PaymentSerializer(serializers.ModelSerializer):
    repair_reference = serializers.CharField(source="repair_request.reference_code", read_only=True)
    customer_email = serializers.EmailField(source="customer.email", read_only=True)
    invoice = InvoiceSerializer(read_only=True)

    class Meta:
        model = Payment
        fields = [
            "id",
            "repair_request",
            "repair_reference",
            "quotation",
            "customer",
            "customer_email",
            "amount",
            "currency",
            "gateway",
            "method",
            "gateway_order_id",
            "gateway_payment_id",
            "status",
            "failure_reason",
            "refund_reference",
            "refund_reason",
            "paid_at",
            "refunded_at",
            "invoice",
            "created_at",
        ]


class CreateOrderInputSerializer(serializers.Serializer):
    repair_request_id = serializers.UUIDField()
    method = serializers.ChoiceField(
        choices=Payment.PaymentMethod.choices,
        default=Payment.PaymentMethod.UPI,
    )


class VerifyPaymentInputSerializer(serializers.Serializer):
    gateway_order_id = serializers.CharField()
    gateway_payment_id = serializers.CharField()
    gateway_signature = serializers.CharField()
    method = serializers.ChoiceField(choices=Payment.PaymentMethod.choices, required=False)


class FailPaymentInputSerializer(serializers.Serializer):
    gateway_order_id = serializers.CharField()
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class RefundInputSerializer(serializers.Serializer):
    reason = serializers.CharField(min_length=3)


class PaymentListView(generics.ListAPIView):
    """List payments scoped to customer or all payments for admin."""

    permission_classes = [IsAuthenticated]
    serializer_class = PaymentSerializer
    filterset_fields = ["status", "method", "repair_request"]
    search_fields = ["repair_request__reference_code", "gateway_order_id", "customer__email"]

    def get_queryset(self):
        user = self.request.user
        qs = Payment.objects.select_related("repair_request", "customer", "quotation").prefetch_related("invoice")
        if user.role == "ADMIN" or user.is_superuser:
            return qs
        if user.role == "CUSTOMER":
            return qs.filter(customer=user)
        return qs.none()


class CreatePaymentOrderView(APIView):
    permission_classes = [IsCustomer]
    throttle_classes = [PaymentRateThrottle]

    def post(self, request):
        serializer = CreateOrderInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = create_payment_order(
            repair_id=serializer.validated_data["repair_request_id"],
            customer_user=request.user,
            method=serializer.validated_data["method"],
        )
        payload = {
            "payment": PaymentSerializer(result["payment"]).data,
            "razorpay_key_id": result["razorpay_key_id"],
            "order_id": result["order_id"],
            "amount_paise": result["amount_paise"],
            "currency": result["currency"],
            "sandbox_mode": result["sandbox_mode"],
        }
        return Response(payload, status=status.HTTP_201_CREATED)


class SandboxCheckoutSimulateView(APIView):
    """
    Dev/test-only helper to produce a genuine HMAC-signed test payment payload
    when PAYMENT_SANDBOX_MODE is enabled and live Razorpay popup is not configured.
    """

    permission_classes = [IsCustomer]

    def post(self, request):
        if not getattr(settings, "PAYMENT_SANDBOX_MODE", False):
            return Response({"detail": "Sandbox simulation is disabled."}, status=status.HTTP_403_FORBIDDEN)
        order_id = request.data.get("gateway_order_id", "")
        payment = generics.get_object_or_404(Payment, gateway_order_id=order_id, customer=request.user)
        payment_id = f"pay_sandbox_{payment.id.hex[:12]}"
        secret = getattr(settings, "RAZORPAY_KEY_SECRET", "") or "sandbox_secret"
        signature = compute_razorpay_signature(order_id, payment_id, secret)
        return Response(
            {
                "gateway_order_id": order_id,
                "gateway_payment_id": payment_id,
                "gateway_signature": signature,
            }
        )


class VerifyPaymentView(APIView):
    permission_classes = [IsCustomer]
    throttle_classes = [PaymentRateThrottle]

    def post(self, request):
        serializer = VerifyPaymentInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payment, invoice = verify_payment_signature(
            customer_user=request.user,
            **serializer.validated_data,
        )
        return Response(
            {
                "payment": PaymentSerializer(payment).data,
                "invoice": InvoiceSerializer(invoice).data,
            }
        )


class MarkPaymentFailedView(APIView):
    permission_classes = [IsCustomer]

    def post(self, request):
        serializer = FailPaymentInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payment = mark_payment_failed(
            customer_user=request.user,
            gateway_order_id=serializer.validated_data["gateway_order_id"],
            reason=serializer.validated_data.get("reason", ""),
        )
        return Response(PaymentSerializer(payment).data)


class RefundPaymentView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, pk):
        serializer = RefundInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payment = refund_payment(
            payment_id=pk,
            admin_user=request.user,
            reason=serializer.validated_data["reason"],
        )
        return Response(PaymentSerializer(payment).data)


class InvoiceDetailView(generics.RetrieveAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = InvoiceSerializer
    queryset = Invoice.objects.select_related("repair_request", "payment")

    def get_object(self):
        invoice = super().get_object()
        user = self.request.user
        if user.role != "ADMIN" and not user.is_superuser and invoice.repair_request.customer_id != user.id:
            raise PermissionDenied("You cannot view another customer's invoice.")
        return invoice


class InvoiceDownloadView(APIView):
    """Serve a printable/downloadable HTML invoice document with strict ownership check."""

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        invoice = generics.get_object_or_404(
            Invoice.objects.select_related("repair_request", "payment"),
            pk=pk,
        )
        user = request.user
        if user.role != "ADMIN" and not user.is_superuser and invoice.repair_request.customer_id != user.id:
            raise PermissionDenied("You cannot download another customer's invoice.")

        rows_html = "".join(
            f"<tr>"
            f"<td>{html.escape(str(item.get('item_type', '')))}</td>"
            f"<td>{html.escape(str(item.get('description', '')))}</td>"
            f"<td>{html.escape(str(item.get('quantity', 1)))}</td>"
            f"<td>INR {html.escape(str(item.get('unit_price', '0.00')))}</td>"
            f"<td>INR {html.escape(str(item.get('line_total', '0.00')))}</td>"
            f"</tr>"
            for item in invoice.line_items
        )

        document = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Invoice {html.escape(invoice.invoice_number)}</title>
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; margin: 40px; color: #0f172a; }}
    .header {{ display: flex; justify-content: space-between; border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; }}
    h1 {{ margin: 0; color: #1d4ed8; }}
    table {{ width: 100%; border-collapse: collapse; margin-top: 24px; }}
    th, td {{ border-bottom: 1px solid #e2e8f0; padding: 10px; text-align: left; }}
    th {{ background: #f8fafc; }}
    .totals {{ margin-top: 24px; text-align: right; }}
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>FIXORA</h1>
      <p>Electronics Repair &amp; Service Platform</p>
    </div>
    <div>
      <strong>Invoice:</strong> {html.escape(invoice.invoice_number)}<br/>
      <strong>Repair Ref:</strong> {html.escape(invoice.repair_request.reference_code)}<br/>
      <strong>Issued:</strong> {invoice.issued_at.strftime('%Y-%m-%d %H:%M UTC')}<br/>
      <strong>Status:</strong> {html.escape(invoice.payment.status)}
    </div>
  </div>
  <p><strong>Billed To:</strong> {html.escape(invoice.customer_name)} ({html.escape(invoice.customer_email)})</p>
  <table>
    <thead><tr><th>Type</th><th>Description</th><th>Qty</th><th>Unit Price</th><th>Line Total</th></tr></thead>
    <tbody>{rows_html}</tbody>
  </table>
  <div class="totals">
    <p>Subtotal: INR {invoice.subtotal}</p>
    <p>Taxes: INR {invoice.tax_amount}</p>
    <h3>Total Paid: INR {invoice.total_amount}</h3>
  </div>
</body>
</html>"""
        response = HttpResponse(document, content_type="text/html; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="{invoice.invoice_number}.html"'
        return response
