"""Endpoint-specific rate limiting throttles."""

from rest_framework.throttling import AnonRateThrottle, UserRateThrottle


class LoginRateThrottle(AnonRateThrottle):
    scope = "login"


class RegisterRateThrottle(AnonRateThrottle):
    scope = "register"


class PasswordResetRateThrottle(AnonRateThrottle):
    scope = "password_reset"


class BookingRateThrottle(UserRateThrottle):
    scope = "booking"


class UploadRateThrottle(UserRateThrottle):
    scope = "upload"


class CoverageRateThrottle(AnonRateThrottle):
    scope = "coverage"


class TriageEstimateRateThrottle(AnonRateThrottle):
    scope = "triage_estimate"


class ContactRateThrottle(AnonRateThrottle):
    scope = "contact"


class SupportReviewRateThrottle(UserRateThrottle):
    scope = "support_review"


class PaymentRateThrottle(UserRateThrottle):
    scope = "payment"


class QuotationRateThrottle(UserRateThrottle):
    scope = "quotation"


class ProfileRateThrottle(UserRateThrottle):
    scope = "profile"


class ChatbotRateThrottle(AnonRateThrottle):
    scope = "chatbot"
