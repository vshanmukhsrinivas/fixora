"""Server-side file, phone, pincode, and domain validation helpers."""

import re

from django.conf import settings
from django.core.exceptions import ValidationError
from PIL import Image, UnidentifiedImageError

PHONE_REGEX = re.compile(r"^\d{10}$")
PINCODE_REGEX = re.compile(r"^\d{6}$")


def normalize_phone_number(value: str) -> str:
    """Strip non-digits and normalize optional +91 country code down to a 10-digit mobile number."""
    raw = (value or "").strip()
    if not raw:
        return ""
    digits = re.sub(r"\D", "", raw)
    if raw.startswith("+91") and len(digits) == 12:
        return digits[2:]
    return digits


def validate_phone_number(value: str, *, required: bool = False) -> str:
    """Validate phone number is an exact 10-digit mobile number."""
    normalized = normalize_phone_number(value)
    if not normalized:
        if required:
            raise ValidationError("A valid 10-digit phone number is required.")
        return ""
    if not PHONE_REGEX.match(normalized):
        raise ValidationError("Enter a valid 10-digit phone number (e.g. 9876543210).")
    return normalized


def validate_postal_code(value: str) -> str:
    """Validate 6-digit postal/pin code."""
    cleaned = (value or "").strip()
    if not PINCODE_REGEX.match(cleaned):
        raise ValidationError("Enter a valid 6-digit postal/pincode (e.g. 560001).")
    return cleaned


def validate_uploaded_image(uploaded_file) -> None:
    """Validate uploaded image size, MIME type, binary integrity, and dimensions."""
    max_mb = getattr(settings, "MAX_UPLOAD_IMAGE_SIZE_MB", 5)
    max_bytes = max_mb * 1024 * 1024
    if uploaded_file.size <= 0:
        raise ValidationError("Uploaded image file is empty.")
    if uploaded_file.size > max_bytes:
        raise ValidationError(f"Image size must not exceed {max_mb} MB.")

    allowed_types = getattr(
        settings,
        "ALLOWED_IMAGE_CONTENT_TYPES",
        ("image/jpeg", "image/png", "image/webp"),
    )
    content_type = getattr(uploaded_file, "content_type", None)
    if content_type and content_type not in allowed_types:
        raise ValidationError(
            f"Unsupported image format '{content_type}'. Allowed formats: JPEG, PNG, WebP."
        )

    pos = uploaded_file.tell() if hasattr(uploaded_file, "tell") else 0
    try:
        img = Image.open(uploaded_file)
        img.verify()
        if img.format not in ("JPEG", "PNG", "WEBP"):
            raise ValidationError("Invalid image binary format. Allowed: JPEG, PNG, WebP.")
        width, height = img.size
        if width <= 0 or height <= 0 or width > 10000 or height > 10000:
            raise ValidationError("Image dimensions must be between 1x1 and 10000x10000 pixels.")
    except ValidationError:
        raise
    except (UnidentifiedImageError, OSError, SyntaxError) as exc:
        raise ValidationError("Uploaded file is not a valid image.") from exc
    finally:
        if hasattr(uploaded_file, "seek"):
            uploaded_file.seek(pos)
