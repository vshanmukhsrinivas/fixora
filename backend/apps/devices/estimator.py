"""Adaptive diagnostic triage and condition-based repair cost estimator."""

from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from .models import DeviceCategory, DeviceModel, SuggestedIssue

TWO_PLACES = Decimal("0.01")


def _q(value: Decimal) -> Decimal:
    return value.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def _find_issue_by_code(category: DeviceCategory, codes: list[str]) -> SuggestedIssue | None:
    issues = list(category.suggested_issues.filter(is_active=True))
    for code in codes:
        for issue in issues:
            if issue.symptom_code.upper() == code.upper():
                return issue
    # Fallback keyword match on title
    for code in codes:
        token = code.replace("_", " ").lower()
        for issue in issues:
            if any(part in issue.title.lower() for part in token.split()):
                return issue
    return issues[0] if issues else None


def _resolve_result(
    *,
    category: DeviceCategory,
    candidate_codes: list[str],
    reasoning: str,
    condition_defaults: dict[str, Any] | None = None,
) -> dict[str, Any]:
    matched = _find_issue_by_code(category, candidate_codes)
    return {
        "status": "RESOLVED",
        "matched_issue": {
            "id": str(matched.id) if matched else None,
            "title": matched.title if matched else "General Hardware Inspection & Diagnostics",
            "symptom_code": matched.symptom_code if matched else "GENERAL_INSPECTION",
            "description": matched.description if matched else "Full technician diagnostic check.",
        },
        "reasoning": reasoning,
        "recommended_condition_defaults": condition_defaults or {},
    }


def _next_question(
    *,
    qid: str,
    prompt: str,
    help_text: str,
    options: list[dict[str, str]],
    step_number: int,
    estimated_max_steps: int = 3,
) -> dict[str, Any]:
    return {
        "status": "IN_PROGRESS",
        "step_number": step_number,
        "estimated_max_steps": estimated_max_steps,
        "question": {
            "id": qid,
            "prompt": prompt,
            "help_text": help_text,
            "options": options,
        },
    }


YES_NO_OPTIONS = [
    {"value": "yes", "label": "Yes"},
    {"value": "no", "label": "No"},
]


def evaluate_diagnostic_triage(category: DeviceCategory, answers: list[dict[str, str]]) -> dict[str, Any]:
    """
    Narrow down a user's device issue in 2-4 minimal questions tailored to the device category.
    Each answer entry has {'question_id': str, 'answer': str}.
    """
    ans_map = {a["question_id"]: a["answer"] for a in answers}
    slug = category.slug.lower()

    # 1. Washing Machine adaptive tree
    if "washing" in slug:
        if "wm_power" not in ans_map:
            return _next_question(
                qid="wm_power",
                prompt="Does the washing machine turn on and light up its control panel?",
                help_text="Check whether the display or LED indicators respond when plugged in.",
                options=YES_NO_OPTIONS,
                step_number=1,
            )
        if ans_map["wm_power"] == "no":
            if "wm_outlet" not in ans_map:
                return _next_question(
                    qid="wm_outlet",
                    prompt="Did it stop suddenly mid-cycle or trip your breaker?",
                    help_text="Helps distinguish between a power/PCB fault and a door latch issue.",
                    options=YES_NO_OPTIONS,
                    step_number=2,
                    estimated_max_steps=2,
                )
            return _resolve_result(
                category=category,
                candidate_codes=["POWER_PCB", "POWER_SUPPLY"],
                reasoning="No panel response typically points to a power supply module or main PCB fault.",
                condition_defaults={"powers_on": False, "severity": "HIGH"},
            )

        if "wm_drain" not in ans_map:
            return _next_question(
                qid="wm_drain",
                prompt="Is water failing to drain or leaking from the machine?",
                help_text="Standing water in the drum or puddles underneath indicate pump/hose faults.",
                options=YES_NO_OPTIONS,
                step_number=2,
            )
        if ans_map["wm_drain"] == "yes":
            return _resolve_result(
                category=category,
                candidate_codes=["DRAIN_PUMP", "WATER_LEAK"],
                reasoning="Drainage or leakage symptoms map directly to the drain pump, filter, or inlet hose.",
                condition_defaults={"powers_on": True, "liquid_exposure": True, "severity": "MODERATE"},
            )

        if "wm_spin" not in ans_map:
            return _next_question(
                qid="wm_spin",
                prompt="Is the drum failing to spin or making loud grinding/vibrating noises?",
                help_text="Checks drive motor, belt, or drum bearing wear.",
                options=YES_NO_OPTIONS,
                step_number=3,
            )
        if ans_map["wm_spin"] == "yes":
            return _resolve_result(
                category=category,
                candidate_codes=["MOTOR_DRUM", "SPIN_BEARING"],
                reasoning="Spin or vibration faults indicate drum bearing, belt, or motor assembly service.",
                condition_defaults={"powers_on": True, "severity": "HIGH"},
            )
        return _resolve_result(
            category=category,
            candidate_codes=["DOOR_LOCK", "POWER_PCB"],
            reasoning="Cycle start issues with working power usually involve the door interlock or control sensor.",
            condition_defaults={"powers_on": True, "severity": "MODERATE"},
        )

    # 2. Microwave / Oven adaptive tree
    if "oven" in slug or "microwave" in slug:
        if "oven_power" not in ans_map:
            return _next_question(
                qid="oven_power",
                prompt="Does the oven display or interior light turn on?",
                help_text="Determines whether AC power is reaching the control board.",
                options=YES_NO_OPTIONS,
                step_number=1,
            )
        if ans_map["oven_power"] == "no":
            return _resolve_result(
                category=category,
                candidate_codes=["POWER_BOARD", "FUSE_THERMAL"],
                reasoning="A dead display points to a thermal fuse, door switch, or main power board.",
                condition_defaults={"powers_on": False, "severity": "MODERATE"},
            )

        if "oven_heat" not in ans_map:
            return _next_question(
                qid="oven_heat",
                prompt="Does it run without heating food properly?",
                help_text="Fan/turntable runs, but food stays cold or heats unevenly.",
                options=YES_NO_OPTIONS,
                step_number=2,
            )
        if ans_map["oven_heat"] == "yes":
            return _resolve_result(
                category=category,
                candidate_codes=["HEATING_ELEMENT", "MAGNETRON"],
                reasoning="Running without heat indicates a magnetron, heating coil, or high-voltage diode fault.",
                condition_defaults={"powers_on": True, "severity": "HIGH"},
            )

        if "oven_mech" not in ans_map:
            return _next_question(
                qid="oven_mech",
                prompt="Are keypad buttons unresponsive, or is there sparking/turntable issues?",
                help_text="Narrows down membrane keypad vs turntable motor / waveguide cover.",
                options=[
                    {"value": "keypad", "label": "Keypad / Touch panel unresponsive"},
                    {"value": "turntable", "label": "Turntable stuck or sparking inside"},
                ],
                step_number=3,
            )
        if ans_map["oven_mech"] == "keypad":
            return _resolve_result(
                category=category,
                candidate_codes=["TOUCH_KEYPAD", "CONTROL_PANEL"],
                reasoning="Unresponsive buttons require membrane keypad or control panel servicing.",
                condition_defaults={"powers_on": True, "severity": "MODERATE"},
            )
        return _resolve_result(
            category=category,
            candidate_codes=["TURNTABLE_WAVEGUIDE", "DOOR_SWITCH"],
            reasoning="Turntable jamming or arcing points to the coupler motor or mica waveguide plate.",
            condition_defaults={"powers_on": True, "severity": "LOW"},
        )

    # 3. Television adaptive tree
    if "tv" in slug or "television" in slug:
        if "tv_power" not in ans_map:
            return _next_question(
                qid="tv_power",
                prompt="Does the TV standby LED light up or do you hear sound?",
                help_text="Separates power board failures from display/backlight faults.",
                options=YES_NO_OPTIONS,
                step_number=1,
            )
        if ans_map["tv_power"] == "no":
            return _resolve_result(
                category=category,
                candidate_codes=["POWER_BOARD"],
                reasoning="No standby light or sound points to a faulty power supply board.",
                condition_defaults={"powers_on": False, "severity": "MODERATE"},
            )
        if "tv_display" not in ans_map:
            return _next_question(
                qid="tv_display",
                prompt="Is the screen completely dark/dim while audio still plays?",
                help_text="Classic symptom of LED backlight strip or T-Con board failure.",
                options=YES_NO_OPTIONS,
                step_number=2,
            )
        if ans_map["tv_display"] == "yes":
            return _resolve_result(
                category=category,
                candidate_codes=["BACKLIGHT_DISPLAY", "DISPLAY"],
                reasoning="Audio without picture indicates LED backlight strips or T-Con board replacement.",
                condition_defaults={"powers_on": True, "severity": "HIGH"},
            )
        return _resolve_result(
            category=category,
            candidate_codes=["HDMI_MAINBOARD", "SOFTWARE"],
            reasoning="Working audio & backlight with port/OS glitches point to HDMI or mainboard servicing.",
            condition_defaults={"powers_on": True, "severity": "MODERATE"},
        )

    # 4. General Electronics / Smartphone / Tablet / Laptop / Desktop / Smartwatch / Console
    if "powers_on" not in ans_map:
        return _next_question(
            qid="powers_on",
            prompt=f"Does your {category.name.lower()} power on or show any sign of life?",
            help_text="Includes screen glow, indicator LEDs, fan spin, or vibration.",
            options=YES_NO_OPTIONS,
            step_number=1,
        )

    if ans_map["powers_on"] == "no":
        if "liquid_spill" not in ans_map:
            return _next_question(
                qid="liquid_spill",
                prompt="Has there been any water, rain, or liquid exposure recently?",
                help_text="Liquid damage requires corrosion cleaning before board testing.",
                options=YES_NO_OPTIONS,
                step_number=2,
            )
        if ans_map["liquid_spill"] == "yes":
            return _resolve_result(
                category=category,
                candidate_codes=["LIQUID_DAMAGE", "MOTHERBOARD"],
                reasoning="No power after liquid exposure indicates ultrasonic board cleaning and short-circuit repair.",
                condition_defaults={"powers_on": False, "liquid_exposure": True, "severity": "HIGH"},
            )

        if "charging_check" not in ans_map:
            return _next_question(
                qid="charging_check",
                prompt="Does the charger feel loose or show zero charging indicator when plugged in?",
                help_text="Helps distinguish charging port/adapter faults from motherboard/PSU failure.",
                options=YES_NO_OPTIONS,
                step_number=3,
            )
        if ans_map["charging_check"] == "yes":
            return _resolve_result(
                category=category,
                candidate_codes=["CHARGING_PORT", "POWER_SUPPLY", "BATTERY"],
                reasoning="Zero charging response typically points to a charging port, sub-board, or power unit.",
                condition_defaults={"powers_on": False, "severity": "MODERATE"},
            )
        return _resolve_result(
            category=category,
            candidate_codes=["MOTHERBOARD", "POWER_SUPPLY"],
            reasoning="Device fails to power on even with power input, indicating motherboard or power IC diagnostics.",
            condition_defaults={"powers_on": False, "severity": "HIGH"},
        )

    # Device powers on -> narrow down symptom in minimal questions
    if "display_issue" not in ans_map:
        return _next_question(
            qid="display_issue",
            prompt="Are you experiencing display or touch issues (cracks, lines, flicker, or blank screen)?",
            help_text="Skip if your screen image and touch/input behave normally.",
            options=YES_NO_OPTIONS,
            step_number=2,
        )
    if ans_map["display_issue"] == "yes":
        return _resolve_result(
            category=category,
            candidate_codes=["DISPLAY", "SCREEN"],
            reasoning="Visual artifacts, touch failure, or glass cracks point to display assembly servicing.",
            condition_defaults={"powers_on": True, "physical_damage": "MINOR", "severity": "MODERATE"},
        )

    if "power_thermal" not in ans_map:
        return _next_question(
            qid="power_thermal",
            prompt="Is the battery draining rapidly, swelling, or is the device overheating/shutting down?",
            help_text="Covers battery health degradation and thermal cooling issues.",
            options=[
                {"value": "battery", "label": "Battery drain / swelling / won't hold charge"},
                {"value": "thermal", "label": "Overheating / loud fan / thermal shutdown"},
                {"value": "neither", "label": "Neither — something else"},
            ],
            step_number=3,
        )
    if ans_map["power_thermal"] == "battery":
        return _resolve_result(
            category=category,
            candidate_codes=["BATTERY"],
            reasoning="Rapid drain or swelling indicates battery cell degradation requiring replacement.",
            condition_defaults={"powers_on": True, "severity": "MODERATE"},
        )
    if ans_map["power_thermal"] == "thermal":
        return _resolve_result(
            category=category,
            candidate_codes=["OVERHEATING", "THERMAL"],
            reasoning="High heat or fan noise points to thermal paste renewal, fan cleaning, or cooling service.",
            condition_defaults={"powers_on": True, "severity": "MODERATE"},
        )

    if "specific_sub" not in ans_map:
        return _next_question(
            qid="specific_sub",
            prompt="Which area best matches the remaining symptom?",
            help_text="Final step to pinpoint the exact component.",
            options=[
                {"value": "ports", "label": "Charging / HDMI / USB port or keyboard/buttons"},
                {"value": "audio_cam", "label": "Speaker, microphone, camera, or sensor"},
                {"value": "software", "label": "OS crash, boot loop, or software sluggishness"},
            ],
            step_number=4,
            estimated_max_steps=4,
        )

    sub = ans_map["specific_sub"]
    if sub == "ports":
        return _resolve_result(
            category=category,
            candidate_codes=["CHARGING_PORT", "KEYBOARD", "HDMI_PORT"],
            reasoning="Connector, keyboard, or port glitches require mechanical port/module replacement.",
            condition_defaults={"powers_on": True, "severity": "MODERATE"},
        )
    if sub == "audio_cam":
        return _resolve_result(
            category=category,
            candidate_codes=["AUDIO_MIC", "CAMERA", "SENSOR"],
            reasoning="Audio, camera, or sensor failures point to modular flex or sensor replacement.",
            condition_defaults={"powers_on": True, "severity": "LOW"},
        )
    return _resolve_result(
        category=category,
        candidate_codes=["SOFTWARE", "OS"],
        reasoning="Boot loops or OS crashes can usually be resolved via firmware recovery & software diagnostics.",
        condition_defaults={"powers_on": True, "severity": "LOW"},
    )


def calculate_repair_estimate(
    *,
    category: DeviceCategory,
    device_model: DeviceModel | None,
    issue: SuggestedIssue | None,
    condition: dict[str, Any],
) -> dict[str, Any]:
    """
    Calculate a transparent repair cost estimate dynamically from:
    - Issue base part & labour cost (from DB, never hardcoded in frontend)
    - Device model tier multiplier
    - User-reported device condition (powers_on, physical_damage, liquid_exposure, severity, age_years)
    """
    base_part = issue.base_part_cost if issue else Decimal("600.00")
    base_labour = issue.base_labour_cost if issue else Decimal("400.00")
    model_mult = device_model.tier_multiplier if device_model else Decimal("1.00")

    factors_applied: list[dict[str, str]] = []
    if device_model and model_mult != Decimal("1.00"):
        factors_applied.append({
            "label": f"{device_model.brand.name} {device_model.name} tier factor",
            "impact": f"×{model_mult} on spare parts",
        })

    parts_cost = _q(base_part * model_mult)
    labour_cost = _q(base_labour)

    # Condition multipliers from user inputs
    powers_on = bool(condition.get("powers_on", True))
    physical_damage = str(condition.get("physical_damage", "NONE")).upper()
    liquid_exposure = bool(condition.get("liquid_exposure", False))
    severity = str(condition.get("severity", "MODERATE")).upper()
    age_years = int(condition.get("age_years", 1) or 0)

    condition_adjustment = Decimal("0.00")

    if not powers_on:
        power_diag = _q(labour_cost * Decimal("0.25"))
        condition_adjustment += power_diag
        factors_applied.append({
            "label": "Device does not power on (circuit/board check)",
            "impact": f"+₹{power_diag}",
        })

    if physical_damage == "MINOR":
        adj = _q(parts_cost * Decimal("0.10"))
        condition_adjustment += adj
        factors_applied.append({
            "label": "Minor housing / frame wear",
            "impact": f"+₹{adj}",
        })
    elif physical_damage == "SEVERE":
        adj = _q(parts_cost * Decimal("0.25"))
        condition_adjustment += adj
        factors_applied.append({
            "label": "Severe physical / frame damage",
            "impact": f"+₹{adj}",
        })

    if liquid_exposure:
        liq_fee = Decimal("450.00")
        condition_adjustment += liq_fee
        factors_applied.append({
            "label": "Ultrasonic corrosion & liquid treatment",
            "impact": f"+₹{liq_fee}",
        })

    severity_mult = Decimal("1.00")
    if severity == "LOW":
        severity_mult = Decimal("0.90")
        factors_applied.append({"label": "Minor issue severity", "impact": "-10% on base estimate"})
    elif severity == "HIGH":
        severity_mult = Decimal("1.20")
        factors_applied.append({"label": "Severe / multi-symptom severity", "impact": "+20% on base estimate"})

    if age_years >= 4:
        age_adj = Decimal("200.00")
        condition_adjustment += age_adj
        factors_applied.append({
            "label": f"Device age ({age_years} yrs — older part sourcing)",
            "impact": f"+₹{age_adj}",
        })

    midpoint = _q(((parts_cost + labour_cost) * severity_mult) + condition_adjustment)
    estimate_min = _q(max(Decimal("299.00"), midpoint * Decimal("0.90")))
    estimate_max = _q(midpoint * Decimal("1.15"))

    recommended_service = "ON_SITE" if category.supports_onsite else "DOORSTEP_PICKUP"

    return {
        "category_name": category.name,
        "device_name": (
            f"{device_model.brand.name} {device_model.name}"
            if device_model
            else category.name
        ),
        "issue_title": issue.title if issue else "General Hardware Inspection & Diagnostics",
        "parts_estimate": str(parts_cost),
        "labour_estimate": str(labour_cost),
        "condition_adjustment": str(_q(condition_adjustment)),
        "estimated_min": str(estimate_min),
        "estimated_max": str(estimate_max),
        "currency": "INR",
        "factors_applied": factors_applied,
        "recommended_service_type": recommended_service,
        "disclaimer": (
            "This is a dynamic pre-inspection estimate based on the device model and reported condition. "
            "Your certified technician will issue an itemized quotation for your approval before any repair begins."
        ),
    }
