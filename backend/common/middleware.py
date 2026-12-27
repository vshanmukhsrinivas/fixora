"""Request tracing, structured access logging, and DoS/exploit hardening middleware."""

import logging
import time
import uuid

from django.http import JsonResponse

logger = logging.getLogger("fixora.requests")

MAX_REQUEST_BODY_BYTES = 12 * 1024 * 1024  # 12 MB ceiling before parsing
SUSPICIOUS_QUERY_TOKENS = ("../", "..\\", "\x00", "<script", "javascript:", "union select")


class SecurityHardeningMiddleware:
    """
    Baseline defense-in-depth middleware against oversized payloads (DoS),
    malformed query strings/path traversal, and missing browser security headers.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        # Reject oversized payloads before body parsing
        raw_len = request.META.get("CONTENT_LENGTH")
        if raw_len:
            try:
                if int(raw_len) > MAX_REQUEST_BODY_BYTES:
                    return JsonResponse(
                        {"detail": "Request payload exceeds the maximum permitted limit."},
                        status=413,
                    )
            except ValueError:
                return JsonResponse({"detail": "Invalid Content-Length header."}, status=400)

        # Reject obvious path traversal or null-byte/script probes in URL or query string
        raw_qs = (request.META.get("QUERY_STRING") or "").lower()
        raw_path = (request.path or "").lower()
        if "\x00" in raw_path or any(tok in raw_qs for tok in SUSPICIOUS_QUERY_TOKENS):
            return JsonResponse({"detail": "Malicious or malformed request rejected."}, status=400)

        response = self.get_response(request)

        response.setdefault("X-Content-Type-Options", "nosniff")
        response.setdefault("X-Frame-Options", "DENY")
        response.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
        response.setdefault("Cross-Origin-Opener-Policy", "same-origin-allow-popups")
        response.setdefault("X-XSS-Protection", "0")
        return response


class RequestLoggingMiddleware:
    """Attach correlation ID and log API request latency without sensitive payloads."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.request_id = request_id
        start = time.monotonic()

        response = self.get_response(request)

        duration_ms = round((time.monotonic() - start) * 1000, 2)
        response["X-Request-ID"] = request_id

        if request.path.startswith("/api/"):
            user_id = (
                str(request.user.id)
                if getattr(request, "user", None) and request.user.is_authenticated
                else "anonymous"
            )
            logger.info(
                "%s %s -> %s (%.2fms)",
                request.method,
                request.path,
                response.status_code,
                duration_ms,
                extra={
                    "request_id": request_id,
                    "extra_data": {
                        "method": request.method,
                        "path": request.path,
                        "status_code": response.status_code,
                        "duration_ms": duration_ms,
                        "user_id": user_id,
                    },
                },
            )
        return response
