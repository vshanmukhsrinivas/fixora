"""Finite State Machine (FSM) governing valid repair lifecycle transitions."""

from django.db import models

from common.exceptions import InvalidStateTransitionError


class RepairStatus(models.TextChoices):
    REQUEST_SUBMITTED = "REQUEST_SUBMITTED", "Request Submitted"
    UNDER_REVIEW = "UNDER_REVIEW", "Under Review"
    TECHNICIAN_ASSIGNED = "TECHNICIAN_ASSIGNED", "Technician Assigned"
    DEVICE_RECEIVED = "DEVICE_RECEIVED", "Device Received"
    DIAGNOSIS_IN_PROGRESS = "DIAGNOSIS_IN_PROGRESS", "Diagnosis In Progress"
    QUOTATION_SENT = "QUOTATION_SENT", "Quotation Sent"
    CUSTOMER_APPROVAL_PENDING = "CUSTOMER_APPROVAL_PENDING", "Customer Approval Pending"
    REPAIR_IN_PROGRESS = "REPAIR_IN_PROGRESS", "Repair In Progress"
    AWAITING_SPARE_PARTS = "AWAITING_SPARE_PARTS", "Awaiting Spare Parts"
    QUALITY_CHECK = "QUALITY_CHECK", "Quality Check"
    REPAIR_COMPLETED = "REPAIR_COMPLETED", "Repair Completed"
    READY_FOR_DELIVERY = "READY_FOR_DELIVERY", "Ready For Delivery"
    DELIVERED = "DELIVERED", "Delivered"
    CLOSED = "CLOSED", "Closed"
    REJECTED = "REJECTED", "Rejected"
    CANCELLED = "CANCELLED", "Cancelled"
    REPAIR_NOT_POSSIBLE = "REPAIR_NOT_POSSIBLE", "Repair Not Possible"


TERMINAL_STATUSES = {
    RepairStatus.CLOSED,
    RepairStatus.REJECTED,
    RepairStatus.CANCELLED,
    RepairStatus.REPAIR_NOT_POSSIBLE,
}

ACTIVE_STATUSES = {
    RepairStatus.REQUEST_SUBMITTED,
    RepairStatus.UNDER_REVIEW,
    RepairStatus.TECHNICIAN_ASSIGNED,
    RepairStatus.DEVICE_RECEIVED,
    RepairStatus.DIAGNOSIS_IN_PROGRESS,
    RepairStatus.QUOTATION_SENT,
    RepairStatus.CUSTOMER_APPROVAL_PENDING,
    RepairStatus.REPAIR_IN_PROGRESS,
    RepairStatus.AWAITING_SPARE_PARTS,
    RepairStatus.QUALITY_CHECK,
    RepairStatus.REPAIR_COMPLETED,
    RepairStatus.READY_FOR_DELIVERY,
}

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    RepairStatus.REQUEST_SUBMITTED: {
        RepairStatus.UNDER_REVIEW,
        RepairStatus.TECHNICIAN_ASSIGNED,
        RepairStatus.CANCELLED,
        RepairStatus.REJECTED,
    },
    RepairStatus.UNDER_REVIEW: {
        RepairStatus.TECHNICIAN_ASSIGNED,
        RepairStatus.CANCELLED,
        RepairStatus.REJECTED,
    },
    RepairStatus.TECHNICIAN_ASSIGNED: {
        RepairStatus.DEVICE_RECEIVED,
        RepairStatus.DIAGNOSIS_IN_PROGRESS,
        RepairStatus.CANCELLED,
        RepairStatus.REJECTED,
    },
    RepairStatus.DEVICE_RECEIVED: {
        RepairStatus.DIAGNOSIS_IN_PROGRESS,
        RepairStatus.CANCELLED,
        RepairStatus.REPAIR_NOT_POSSIBLE,
    },
    RepairStatus.DIAGNOSIS_IN_PROGRESS: {
        RepairStatus.QUOTATION_SENT,
        RepairStatus.CUSTOMER_APPROVAL_PENDING,
        RepairStatus.REPAIR_NOT_POSSIBLE,
    },
    RepairStatus.QUOTATION_SENT: {
        RepairStatus.CUSTOMER_APPROVAL_PENDING,
        RepairStatus.REPAIR_IN_PROGRESS,
        RepairStatus.CANCELLED,
        RepairStatus.REPAIR_NOT_POSSIBLE,
    },
    RepairStatus.CUSTOMER_APPROVAL_PENDING: {
        RepairStatus.REPAIR_IN_PROGRESS,
        RepairStatus.QUOTATION_SENT,
        RepairStatus.CANCELLED,
        RepairStatus.REPAIR_NOT_POSSIBLE,
    },
    RepairStatus.REPAIR_IN_PROGRESS: {
        RepairStatus.AWAITING_SPARE_PARTS,
        RepairStatus.QUALITY_CHECK,
        RepairStatus.REPAIR_COMPLETED,
        RepairStatus.QUOTATION_SENT,
        RepairStatus.REPAIR_NOT_POSSIBLE,
    },
    RepairStatus.AWAITING_SPARE_PARTS: {
        RepairStatus.REPAIR_IN_PROGRESS,
        RepairStatus.QUOTATION_SENT,
        RepairStatus.REPAIR_NOT_POSSIBLE,
        RepairStatus.CANCELLED,
    },
    RepairStatus.QUALITY_CHECK: {
        RepairStatus.REPAIR_COMPLETED,
        RepairStatus.REPAIR_IN_PROGRESS,
    },
    RepairStatus.REPAIR_COMPLETED: {
        RepairStatus.READY_FOR_DELIVERY,
        RepairStatus.DELIVERED,
    },
    RepairStatus.READY_FOR_DELIVERY: {
        RepairStatus.DELIVERED,
    },
    RepairStatus.DELIVERED: {
        RepairStatus.CLOSED,
    },
    RepairStatus.CLOSED: set(),
    RepairStatus.REJECTED: set(),
    RepairStatus.CANCELLED: set(),
    RepairStatus.REPAIR_NOT_POSSIBLE: set(),
}


def validate_transition(current_status: str, target_status: str) -> None:
    """Ensure transition from current_status to target_status is permitted."""
    if current_status == target_status:
        raise InvalidStateTransitionError(
            f"Repair is already in '{current_status}' status."
        )
    allowed = ALLOWED_TRANSITIONS.get(current_status, set())
    if target_status not in allowed:
        raise InvalidStateTransitionError(
            f"Transition from '{current_status}' to '{target_status}' is not allowed."
        )


def get_allowed_next_statuses(current_status: str) -> list[str]:
    return sorted(ALLOWED_TRANSITIONS.get(current_status, set()))
