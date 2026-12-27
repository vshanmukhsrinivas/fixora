"""Consistent API error envelope and domain exception classes."""

import logging

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger("fixora.exceptions")


class BusinessRuleViolation(APIException):
    """Raised when a domain business invariant is violated."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "Operation violates a business rule."
    default_code = "BUSINESS_RULE_VIOLATION"


class InvalidStateTransitionError(BusinessRuleViolation):
    """Raised when a repair or quotation state transition is invalid."""

    default_detail = "Invalid status transition requested."
    default_code = "INVALID_STATE_TRANSITION"


class ResourceConflictError(APIException):
    """Raised on concurrent modification or duplicate resource conflicts."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "Resource conflict occurred."
    default_code = "RESOURCE_CONFLICT"


def _extract_error_message(data: object) -> str:
    if isinstance(data, dict):
        if "detail" in data:
            return str(data["detail"])
        for key, value in data.items():
            if isinstance(value, list) and value:
                return f"{key}: {value[0]}"
            if isinstance(value, str):
                return f"{key}: {value}"
        return "Validation failed."
    if isinstance(data, list) and data:
        return str(data[0])
    return str(data)


def custom_exception_handler(exc: Exception, context: dict) -> Response | None:
    """Wrap DRF and domain exceptions into a uniform JSON error envelope."""
    if isinstance(exc, DjangoValidationError):
        exc = ValidationError(exc.message_dict if hasattr(exc, "message_dict") else exc.messages)
    elif isinstance(exc, IntegrityError):
        logger.warning("Database integrity error: %s", str(exc))
        exc = ResourceConflictError("A conflicting record already exists or constraint failed.")

    response = exception_handler(exc, context)
    if response is None:
        return None

    code = getattr(exc, "default_code", "API_ERROR")
    if isinstance(exc, APIException):
        codes = exc.get_codes()
        if isinstance(codes, str):
            code = codes.upper()
        elif isinstance(exc, ValidationError):
            code = "VALIDATION_ERROR"

    message = _extract_error_message(response.data)
    response.data = {
        "error": {
            "code": str(code).upper(),
            "message": message,
            "details": response.data,
        }
    }
    return response
