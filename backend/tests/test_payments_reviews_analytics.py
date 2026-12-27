"""Payment signature verification, invoices, refunds, reviews, support tickets, and analytics tests."""

import pytest

from apps.payments.services import compute_razorpay_signature


@pytest.mark.django_db
def test_payments_signature_verification_invoices_refunds_reviews_and_analytics(
    api_client,
    customer_user,
    technician_user,
    admin_user,
    seed_catalog,
    customer_address,
    future_date,
):
    # Setup repair + approved quotation
    api_client.force_authenticate(user=customer_user)
    booking = api_client.post(
        "/api/v1/repairs/",
        {
            "category": str(seed_catalog["category"].id),
            "brand_name": "Samsung",
            "model_name": "Galaxy S24",
            "issue_description": "Charging port loose",
            "service_type": "WALK_IN",
            "scheduled_date": future_date,
            "time_slot": str(seed_catalog["time_slot"].id),
        },
        format="json",
    )
    repair_id = booking.data["id"]

    # Cannot initiate payment before quotation approval
    api_client.force_authenticate(user=customer_user)
    pre_pay = api_client.post(
        "/api/v1/payments/create-order/",
        {"repair_request_id": repair_id, "method": "UPI"},
        format="json",
    )
    assert pre_pay.status_code == 400

    # Admin assigns tech & tech issues quotation
    api_client.force_authenticate(user=admin_user)
    api_client.post(
        f"/api/v1/assignments/repairs/{repair_id}/assign/",
        {"technician_id": str(technician_user.id)},
        format="json",
    )
    api_client.force_authenticate(user=technician_user)
    quote = api_client.post(
        f"/api/v1/quotations/repairs/{repair_id}/",
        {
            "items": [
                {"item_type": "PART", "description": "USB-C Sub-board", "quantity": 1, "unit_price": "900.00"},
                {"item_type": "LABOUR", "description": "Soldering & testing", "quantity": 1, "unit_price": "300.00"},
            ],
            "tax_rate_percent": "18.00",
        },
        format="json",
    )
    quote_id = quote.data["id"]

    api_client.force_authenticate(user=customer_user)
    api_client.post(f"/api/v1/quotations/{quote_id}/approve/", {}, format="json")

    # Create payment order
    order_resp = api_client.post(
        "/api/v1/payments/create-order/",
        {"repair_request_id": repair_id, "method": "UPI"},
        format="json",
    )
    assert order_resp.status_code == 201
    order_id = order_resp.data["order_id"]
    payment_id = order_resp.data["payment"]["id"]

    # Tampered signature must fail & mark FAILED
    bad_verify = api_client.post(
        "/api/v1/payments/verify/",
        {
            "gateway_order_id": order_id,
            "gateway_payment_id": "pay_tampered_123",
            "gateway_signature": "forged_signature",
        },
        format="json",
    )
    assert bad_verify.status_code == 400

    # Retry with a fresh order and valid HMAC signature
    order2 = api_client.post(
        "/api/v1/payments/create-order/",
        {"repair_request_id": repair_id, "method": "CARD"},
        format="json",
    )
    order2_id = order2.data["order_id"]
    pay2_id = order2.data["payment"]["id"]
    gw_pay_id = "pay_valid_999"
    valid_sig = compute_razorpay_signature(order2_id, gw_pay_id, "rzp_test_secret_fixora_456")

    good_verify = api_client.post(
        "/api/v1/payments/verify/",
        {
            "gateway_order_id": order2_id,
            "gateway_payment_id": gw_pay_id,
            "gateway_signature": valid_sig,
        },
        format="json",
    )
    assert good_verify.status_code == 200
    assert good_verify.data["payment"]["status"] == "SUCCESS"
    invoice_id = good_verify.data["invoice"]["id"]
    assert good_verify.data["invoice"]["total_amount"] == "1416.00"

    # Download invoice HTML
    dl = api_client.get(f"/api/v1/payments/invoices/{invoice_id}/download/")
    assert dl.status_code == 200
    assert b"FIXORA" in dl.content

    # Complete repair so customer can submit review
    api_client.force_authenticate(user=technician_user)
    for target in ("REPAIR_IN_PROGRESS", "REPAIR_COMPLETED", "DELIVERED"):
        assert (
            api_client.post(
                f"/api/v1/repairs/{repair_id}/transition/",
                {"status": target},
                format="json",
            ).status_code
            == 200
        )

    # Customer submits review; duplicate review is blocked
    api_client.force_authenticate(user=customer_user)
    rev1 = api_client.post(
        "/api/v1/feedback/reviews/",
        {"repair_request": repair_id, "rating": 5, "comment": "Super clean repair!"},
        format="json",
    )
    assert rev1.status_code == 201
    rev_dup = api_client.post(
        "/api/v1/feedback/reviews/",
        {"repair_request": repair_id, "rating": 4, "comment": "Duplicate"},
        format="json",
    )
    assert rev_dup.status_code == 400

    # Customer raises support ticket; admin resolves it
    ticket = api_client.post(
        "/api/v1/feedback/support-tickets/",
        {
            "repair_request": repair_id,
            "category": "QUALITY",
            "subject": "Follow-up cable question",
            "description": "Which wattage charger is recommended?",
        },
        format="json",
    )
    assert ticket.status_code == 201
    ticket_id = ticket.data["id"]

    api_client.force_authenticate(user=admin_user)
    resolve_resp = api_client.post(
        f"/api/v1/feedback/support-tickets/{ticket_id}/respond/",
        {"status": "RESOLVED", "admin_response": "Use a 25W PD certified adapter."},
        format="json",
    )
    assert resolve_resp.status_code == 200
    assert resolve_resp.data["status"] == "RESOLVED"

    # Admin analytics reflects real DB revenue before & after refund
    analytics = api_client.get("/api/v1/admin/analytics/")
    assert analytics.status_code == 200
    assert analytics.data["total_revenue"] == "1416.00"
    assert analytics.data["total_requests"] == 1

    refund = api_client.post(
        f"/api/v1/payments/{pay2_id}/refund/",
        {"reason": "Customer goodwill adjustment"},
        format="json",
    )
    assert refund.status_code == 200
    assert refund.data["status"] == "REFUNDED"
    assert payment_id != pay2_id
