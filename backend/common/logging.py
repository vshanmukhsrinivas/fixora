"""Structured JSON logging and sensitive field redaction."""

import json
import logging
import re

SENSITIVE_KEYS = {
    "password",
    "new_password",
    "old_password",
    "token",
    "access",
    "refresh",
    "authorization",
    "secret",
    "razorpay_signature",
    "api_key",
}

SENSITIVE_PATTERN = re.compile(
    r"(password|token|secret|authorization|razorpay_signature)\s*[:=]\s*[^\s,;]+",
    re.IGNORECASE,
)


def redact_dict(data: object) -> object:
    """Recursively mask sensitive keys inside structured payloads."""
    if isinstance(data, dict):
        return {
            k: ("***REDACTED***" if str(k).lower() in SENSITIVE_KEYS else redact_dict(v))
            for k, v in data.items()
        }
    if isinstance(data, list):
        return [redact_dict(item) for item in data]
    return data


class SensitiveDataFilter(logging.Filter):
    """Scrub secrets from log messages and extra attributes."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = SENSITIVE_PATTERN.sub(r"\1=***REDACTED***", record.msg)
        if hasattr(record, "extra_data"):
            record.extra_data = redact_dict(record.extra_data)
        return True


class JsonLogFormatter(logging.Formatter):
    """Emit structured single-line JSON logs suitable for log aggregators."""

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        if hasattr(record, "request_id"):
            payload["request_id"] = record.request_id
        if hasattr(record, "extra_data"):
            payload["data"] = record.extra_data
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str)
