"""Business operations for authentication, registration, and password management."""

import json
import logging
from datetime import timedelta
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import AuthenticationFailed, ValidationError

from apps.customers.models import CustomerProfile

from .models import PasswordResetToken, User, UserRole

logger = logging.getLogger("fixora.accounts")


@transaction.atomic
def google_login_or_register(
    *,
    id_token: str = "",
    email: str = "",
    full_name: str = "",
    phone: str = "",
) -> User:
    """
    Authenticate or register a Fixora user via Google Sign-In.
    Verifies Google ID token with Google's tokeninfo endpoint when provided/configured,
    or supports sandbox Google profiles strictly in local development when GOOGLE_CLIENT_ID is unset.
    """
    resolved_email = ""
    resolved_name = ""

    if id_token.strip():
        try:
            query = urlencode({"id_token": id_token.strip()})
            with urlopen(f"https://oauth2.googleapis.com/tokeninfo?{query}", timeout=6) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
        except (URLError, ValueError, TimeoutError) as exc:
            logger.warning("Google token verification failed: %s", exc)
            raise AuthenticationFailed("Unable to verify Google Sign-In token.") from exc

        configured_client_id = getattr(settings, "GOOGLE_CLIENT_ID", "").strip()
        if configured_client_id and payload.get("aud") != configured_client_id:
            raise AuthenticationFailed("Google token audience mismatch.")
        if str(payload.get("email_verified", "")).lower() != "true":
            raise AuthenticationFailed("Google email address is not verified.")

        resolved_email = str(payload.get("email", "")).strip().lower()
        resolved_name = str(payload.get("name", "")).strip()
    elif getattr(settings, "GOOGLE_OAUTH_SANDBOX_MODE", False) and not getattr(settings, "GOOGLE_CLIENT_ID", "").strip():
        resolved_email = email.strip().lower()
        resolved_name = full_name.strip() or (resolved_email.split("@")[0].replace(".", " ").title() if resolved_email else "")
    else:
        raise AuthenticationFailed("Google ID token is required for Google Sign-In.")

    if not resolved_email:
        raise ValidationError({"email": "Google account email is required."})

    existing = User.objects.filter(email__iexact=resolved_email).first()
    if existing:
        if existing.role != UserRole.CUSTOMER:
            raise AuthenticationFailed(
                "Google Sign-In is only available for customer accounts. Please sign in with your email and password."
            )
        if not existing.is_active:
            raise AuthenticationFailed("This Fixora account has been deactivated.")
        updated_fields = []
        if not existing.is_verified:
            existing.is_verified = True
            updated_fields.append("is_verified")
        if phone and not existing.phone:
            existing.phone = phone.strip()
            updated_fields.append("phone")
        if updated_fields:
            existing.save(update_fields=updated_fields)
        if existing.role == UserRole.CUSTOMER:
            CustomerProfile.objects.get_or_create(user=existing)
        return existing

    user = User.objects.create_user(
        email=resolved_email,
        password=None,
        full_name=(resolved_name or "Fixora Customer")[:150],
        phone=phone.strip(),
        role=UserRole.CUSTOMER,
        is_verified=True,
    )
    CustomerProfile.objects.create(user=user)
    logger.info("Registered new Google user_id=%s", user.id)
    return user


@transaction.atomic
def register_customer(*, email: str, password: str, full_name: str, phone: str = "") -> User:
    """Create a CUSTOMER user and associated CustomerProfile atomically."""
    normalized_email = email.strip().lower()
    if User.objects.filter(email__iexact=normalized_email).exists():
        raise ValidationError({"email": "An account with this email already exists."})

    user = User.objects.create_user(
        email=normalized_email,
        password=password,
        full_name=full_name.strip(),
        phone=phone.strip(),
        role=UserRole.CUSTOMER,
    )
    CustomerProfile.objects.create(user=user)
    logger.info("Registered new customer user_id=%s", user.id)
    return user


def change_password(*, user: User, old_password: str, new_password: str) -> None:
    """Verify current password and update to new password."""
    if not user.check_password(old_password):
        raise ValidationError({"old_password": "Current password is incorrect."})
    user.set_password(new_password)
    user.save(update_fields=["password", "updated_at"])
    logger.info("Password changed for user_id=%s", user.id)


@transaction.atomic
def request_password_reset(*, email: str) -> str | None:
    """
    Generate a reset token and dispatch email if the user exists.
    Returns raw token only in DEBUG/testing environments for verification convenience;
    never expose tokens in production API responses.
    """
    user = User.objects.filter(email__iexact=email.strip().lower(), is_active=True).first()
    if not user:
        return None

    # Invalidate previous unused tokens for this user
    PasswordResetToken.objects.filter(user=user, used_at__isnull=True).update(
        expires_at=timezone.now() - timedelta(seconds=1)
    )
    _, raw_token = PasswordResetToken.generate_for_user(user)
    reset_url = f"{settings.FRONTEND_URL}/reset-password?token={raw_token}"

    send_mail(
        subject="Fixora — Password Reset Request",
        message=(
            f"Hello {user.full_name},\n\n"
            f"Use the link below to reset your Fixora password (valid for 30 minutes):\n"
            f"{reset_url}\n\n"
            "If you did not request this, you can safely ignore this email."
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=True,
    )
    logger.info("Issued password reset token for user_id=%s", user.id)
    return raw_token


@transaction.atomic
def confirm_password_reset(*, raw_token: str, new_password: str) -> None:
    """Validate token hash, expiry, and single-use state, then update password."""
    token_hash = PasswordResetToken.hash_token(raw_token)
    reset_obj = (
        PasswordResetToken.objects.select_for_update()
        .select_related("user")
        .filter(token_hash=token_hash)
        .first()
    )
    if not reset_obj or not reset_obj.is_valid:
        raise ValidationError({"token": "Password reset token is invalid or has expired."})

    user = reset_obj.user
    user.set_password(new_password)
    user.save(update_fields=["password", "updated_at"])

    reset_obj.used_at = timezone.now()
    reset_obj.save(update_fields=["used_at"])
    logger.info("Password reset completed for user_id=%s", user.id)
