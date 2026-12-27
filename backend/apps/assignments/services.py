"""Assignment and technician acceptance/rejection business operations."""

import logging

from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import User, UserRole
from apps.notifications.services import create_notification
from apps.repairs.models import RepairRequest, RepairStatusHistory
from apps.repairs.state_machine import ACTIVE_STATUSES, TERMINAL_STATUSES, RepairStatus
from common.exceptions import BusinessRuleViolation

from .models import RepairAssignment

logger = logging.getLogger("fixora.assignments")


@transaction.atomic
def auto_assign_supervisor(repair: RepairRequest) -> User | None:
    """Automatically assign a monitoring supervisor (least active load) to a repair request."""
    if repair.assigned_supervisor_id:
        return repair.assigned_supervisor

    supervisor = (
        User.objects.filter(role=UserRole.SUPERVISOR, is_active=True)
        .annotate(
            active_supervised=Count(
                "supervised_repairs",
                filter=Q(supervised_repairs__status__in=ACTIVE_STATUSES),
            )
        )
        .order_by("active_supervised", "date_joined")
        .first()
    )
    if not supervisor:
        supervisor = User.objects.filter(role=UserRole.ADMIN, is_active=True).order_by("date_joined").first()

    if supervisor:
        repair.assigned_supervisor = supervisor
        repair.save(update_fields=["assigned_supervisor", "updated_at"])
        create_notification(
            user=supervisor,
            repair_request=repair,
            event_type="SUPERVISOR_ASSIGNED",
            title=f"Monitoring Assigned: {repair.reference_code}",
            message=(
                f"You are monitoring {repair.device.brand_name} {repair.device.model_name} "
                f"for {repair.customer.full_name}."
            ),
            idempotency_key=f"supervisor:{repair.id}:{supervisor.id}",
        )
    return supervisor


def _numeric_pin_distance(pin_a: str, pin_b: str) -> int:
    """Compute numeric proximity heuristic between 6-digit Indian pincodes."""
    if pin_a.isdigit() and pin_b.isdigit():
        return abs(int(pin_a) - int(pin_b))
    return 999999


def _technician_proximity_score(profile, *, postal_code: str, city: str, state: str, active_count: int):
    """
    Rank technicians by location proximity to the customer's address:
      Tier 0: Exact postal_code match in technician's service_areas
      Tier 1: Same city in technician's service_areas (ordered by numeric pincode distance)
      Tier 2: Same state in technician's service_areas (ordered by numeric pincode distance)
      Tier 3: Other areas (ordered by numeric pincode distance)
    Tie-broken by active workload, then experience & employee code.
    """
    areas = list(profile.service_areas.filter(is_active=True))
    if not areas:
        return (4, 999999, active_count, -profile.years_experience, profile.employee_code)

    target_pin = (postal_code or "").strip()
    target_city = (city or "").strip().lower()
    target_state = (state or "").strip().lower()

    best_tier = 3
    best_dist = 999999
    for area in areas:
        pin_dist = _numeric_pin_distance(area.postal_code, target_pin) if target_pin else 0
        if target_pin and area.postal_code == target_pin:
            tier = 0
            pin_dist = 0
        elif target_city and area.city.strip().lower() == target_city:
            tier = 1
        elif target_state and area.state.strip().lower() == target_state:
            tier = 2
        else:
            tier = 3

        if (tier, pin_dist) < (best_tier, best_dist):
            best_tier = tier
            best_dist = pin_dist

    return (best_tier, best_dist, active_count, -profile.years_experience, profile.employee_code)


@transaction.atomic
def auto_assign_nearest_technician(repair: RepairRequest, actor=None) -> RepairAssignment | None:
    """
    Automatically assign the nearest available skill-matched technician based on
    customer's pickup address pincode/city/state (or walk-in centre fallback).
    """
    if repair.assigned_technician_id or repair.status in TERMINAL_STATUSES:
        return None

    snapshot = repair.address_snapshot or {}
    postal_code = str(snapshot.get("postal_code", "")).strip()
    city = str(snapshot.get("city", "")).strip()
    state = str(snapshot.get("state", "")).strip()

    candidates = (
        User.objects.select_related("technician_profile")
        .prefetch_related("technician_profile__service_areas", "technician_profile__skills")
        .filter(
            role=UserRole.TECHNICIAN,
            is_active=True,
            technician_profile__is_available=True,
            technician_profile__skills=repair.device.category,
        )
        .distinct()
    )

    scored = []
    for tech in candidates:
        profile = tech.technician_profile
        active_count = RepairRequest.objects.filter(
            assigned_technician=tech,
            status__in=ACTIVE_STATUSES,
        ).count()
        if active_count >= profile.max_concurrent_jobs:
            continue
        score = _technician_proximity_score(
            profile,
            postal_code=postal_code,
            city=city,
            state=state,
            active_count=active_count,
        )
        scored.append((score, tech))

    if not scored:
        return None

    scored.sort(key=lambda item: item[0])
    best_score, best_tech = scored[0]
    tier = best_score[0]
    reason_map = {
        0: f"exact pincode match ({postal_code})",
        1: f"nearest in {city}",
        2: f"nearest in {state}",
        3: "closest available regional technician",
        4: "available technician",
    }
    note = f"Auto-assigned nearest available technician ({reason_map.get(tier, 'location match')})."
    assigner = repair.assigned_supervisor or actor or best_tech
    return assign_technician(
        repair_id=repair.id,
        technician_user_id=best_tech.id,
        admin_user=assigner,
        note=note,
    )


@transaction.atomic
def assign_technician(*, repair_id, technician_user_id, admin_user, note: str = "") -> RepairAssignment:
    """Assign or reassign a repair request to a verified, available technician."""
    repair = RepairRequest.objects.select_for_update().select_related("customer", "device").get(pk=repair_id)
    if repair.status in TERMINAL_STATUSES:
        raise BusinessRuleViolation("Cannot assign a technician to a closed or terminated repair request.")

    tech = User.objects.select_related("technician_profile").filter(
        pk=technician_user_id,
        role=UserRole.TECHNICIAN,
        is_active=True,
    ).first()
    if not tech or not hasattr(tech, "technician_profile"):
        raise ValidationError({"technician_id": "Selected user is not an active technician."})

    profile = tech.technician_profile
    if not profile.is_available:
        raise BusinessRuleViolation("Selected technician is currently marked unavailable.")

    active_count = RepairRequest.objects.filter(
        assigned_technician=tech,
        status__in=ACTIVE_STATUSES,
    ).exclude(pk=repair.pk).count()
    if active_count >= profile.max_concurrent_jobs:
        raise BusinessRuleViolation(
            f"Technician has reached maximum concurrent workload ({profile.max_concurrent_jobs} jobs)."
        )

    # Mark any previous pending/accepted assignments as REASSIGNED
    RepairAssignment.objects.filter(
        repair_request=repair,
        status__in=[RepairAssignment.AssignmentStatus.PENDING, RepairAssignment.AssignmentStatus.ACCEPTED],
    ).update(status=RepairAssignment.AssignmentStatus.REASSIGNED)

    assignment = RepairAssignment.objects.create(
        repair_request=repair,
        technician=tech,
        assigned_by=admin_user,
        status=RepairAssignment.AssignmentStatus.PENDING,
        note=note.strip(),
    )

    previous_status = repair.status
    repair.assigned_technician = tech
    if repair.status in (RepairStatus.REQUEST_SUBMITTED, RepairStatus.UNDER_REVIEW):
        repair.status = RepairStatus.TECHNICIAN_ASSIGNED
        repair.save(update_fields=["assigned_technician", "status", "updated_at"])
        RepairStatusHistory.objects.create(
            repair_request=repair,
            from_status=previous_status,
            to_status=RepairStatus.TECHNICIAN_ASSIGNED,
            changed_by=admin_user,
            note=f"Assigned to technician {tech.full_name}. {note}".strip(),
        )
    else:
        repair.save(update_fields=["assigned_technician", "updated_at"])
        RepairStatusHistory.objects.create(
            repair_request=repair,
            from_status=previous_status,
            to_status=previous_status,
            changed_by=admin_user,
            note=f"Reassigned to technician {tech.full_name}. {note}".strip(),
        )

    create_notification(
        user=repair.customer,
        repair_request=repair,
        event_type="TECHNICIAN_ASSIGNED",
        title=f"Technician Assigned for {repair.reference_code}",
        message=f"{tech.full_name} has been assigned to your {repair.device.brand_name} {repair.device.model_name} repair.",
        idempotency_key=f"assignment:{assignment.id}:customer",
    )
    create_notification(
        user=tech,
        repair_request=repair,
        event_type="JOB_ASSIGNED",
        title=f"New Job Assigned: {repair.reference_code}",
        message=f"You have been assigned a {repair.device.brand_name} {repair.device.model_name} repair.",
        idempotency_key=f"assignment:{assignment.id}:tech",
    )

    logger.info("Assigned repair=%s to technician=%s", repair.reference_code, tech.id)
    return assignment


@transaction.atomic
def respond_to_assignment(
    *,
    assignment_id,
    technician_user,
    accept: bool,
    note: str = "",
    estimated_completion_date=None,
) -> RepairAssignment:
    """Allow the assigned technician to accept or reject a pending assignment."""
    assignment = (
        RepairAssignment.objects.select_for_update()
        .select_related("repair_request", "repair_request__customer")
        .get(pk=assignment_id)
    )
    if assignment.technician_id != technician_user.id:
        raise PermissionDenied("You can only respond to your own assignments.")

    if assignment.status != RepairAssignment.AssignmentStatus.PENDING:
        raise BusinessRuleViolation("This assignment has already been responded to or reassigned.")

    assignment.responded_at = timezone.now()
    if accept:
        assignment.status = RepairAssignment.AssignmentStatus.ACCEPTED
        assignment.note = note.strip() or assignment.note
        assignment.save(update_fields=["status", "note", "responded_at", "updated_at"])

        repair = RepairRequest.objects.select_for_update().get(pk=assignment.repair_request_id)
        if estimated_completion_date:
            repair.estimated_completion_date = estimated_completion_date
            repair.save(update_fields=["estimated_completion_date", "updated_at"])
        assignment.repair_request = repair

        est_note = (
            f" Estimated completion date: {estimated_completion_date.isoformat()}."
            if estimated_completion_date
            else ""
        )
        RepairStatusHistory.objects.create(
            repair_request=repair,
            from_status=repair.status,
            to_status=repair.status,
            changed_by=technician_user,
            note=f"Technician {technician_user.full_name} accepted the assignment.{est_note}",
        )
        if estimated_completion_date:
            create_notification(
                user=repair.customer,
                repair_request=repair,
                event_type="ASSIGNMENT_ACCEPTED",
                title=f"Repair Accepted: {repair.reference_code}",
                message=(
                    f"{technician_user.full_name} accepted your repair and set an estimated completion "
                    f"date of {estimated_completion_date.isoformat()}."
                ),
                idempotency_key=f"assignment:{assignment.id}:accepted",
            )
    else:
        if not note.strip():
            raise ValidationError({"note": "Please provide a reason when rejecting an assignment."})
        assignment.status = RepairAssignment.AssignmentStatus.REJECTED
        assignment.note = note.strip()
        assignment.save(update_fields=["status", "note", "responded_at", "updated_at"])

        repair = RepairRequest.objects.select_for_update().get(pk=assignment.repair_request_id)
        prev = repair.status
        repair.assigned_technician = None
        if repair.status == RepairStatus.TECHNICIAN_ASSIGNED:
            repair.status = RepairStatus.UNDER_REVIEW
        repair.save(update_fields=["assigned_technician", "status", "updated_at"])
        RepairStatusHistory.objects.create(
            repair_request=repair,
            from_status=prev,
            to_status=repair.status,
            changed_by=technician_user,
            note=f"Technician rejected assignment: {note.strip()}",
        )
    return assignment
