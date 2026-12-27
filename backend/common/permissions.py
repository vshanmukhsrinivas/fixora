"""Role-based and object-level permission classes."""

from rest_framework.permissions import BasePermission


class IsCustomer(BasePermission):
    """Allow access only to authenticated users with CUSTOMER role."""

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "CUSTOMER"
        )


class IsTechnician(BasePermission):
    """Allow access only to authenticated users with TECHNICIAN role."""

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "TECHNICIAN"
        )


class IsSupervisor(BasePermission):
    """Allow access only to authenticated users with SUPERVISOR role."""

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == "SUPERVISOR"
        )


class IsAdminRole(BasePermission):
    """Allow access only to authenticated users with ADMIN role or Django superuser."""

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.user.role == "ADMIN" or request.user.is_superuser)
        )


class IsAdminOrSupervisor(BasePermission):
    """Allow access to administrators and repair supervisors."""

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.user.role in ("ADMIN", "SUPERVISOR") or request.user.is_superuser)
        )


class IsAdminOrTechnician(BasePermission):
    """Allow access to administrators, supervisors, and technicians."""

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.user.role in ("ADMIN", "SUPERVISOR", "TECHNICIAN") or request.user.is_superuser)
        )
