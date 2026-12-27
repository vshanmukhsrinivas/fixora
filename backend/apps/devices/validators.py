"""Server-side device brand/category/model consistency and fuzzy matching validators."""

import re
from difflib import SequenceMatcher
from typing import Any

from rest_framework.exceptions import ValidationError

from .models import Brand, DeviceCategory, DeviceModel

# Signature keywords mapped to their canonical brand (slug, display_name)
BRAND_SIGNATURES: list[tuple[str, str, tuple[str, ...]]] = [
    ("apple", "Apple", ("iphone", "ipad", "macbook", "imac", "mac mini", "mac studio", "apple watch", "airpods")),
    ("samsung", "Samsung", ("galaxy", "ecobubble", "qled", "crystal 4k", "bespoke", "wa70", "mc28")),
    ("google", "Google", ("pixel", "nexus")),
    ("oneplus", "OnePlus", ("oneplus", "nord")),
    ("xiaomi", "Xiaomi", ("redmi", "poco", "xiaomi", "mi pad", "mi tv")),
    ("dell", "Dell", ("inspiron", "xps", "latitude", "vostro", "alienware", "optiplex")),
    ("hp", "HP", ("pavilion", "envy", "victus", "omen", "spectre", "elitebook", "prodesk")),
    ("lenovo", "Lenovo", ("thinkpad", "ideapad", "legion", "yoga", "thinkcentre")),
    ("sony", "Sony", ("playstation", "ps5", "ps4", "bravia", "xperia")),
    ("lg", "LG", ("oled c", "oled b", "uq7500", "neochef", "ai dd", "thinq")),
    ("ifb", "IFB", ("senator", "diva aqua", "20pm")),
    ("bosch", "Bosch", ("serie 4", "serie 6", "serie 8")),
    ("whirlpool", "Whirlpool", ("magicook", "bloomwash")),
]

# Category keywords that conflict with incompatible categories
CATEGORY_SIGNATURES: list[tuple[str, tuple[str, ...]]] = [
    ("smartphone", ("iphone", "galaxy s", "galaxy a", "galaxy m", "pixel", "oneplus", "nord", "redmi", "poco")),
    ("laptop", ("macbook", "xps", "inspiron", "latitude", "pavilion", "envy", "victus", "thinkpad", "ideapad", "legion")),
    ("tablet", ("ipad", "galaxy tab", "oneplus pad", "tab p11")),
    ("smartwatch", ("apple watch", "galaxy watch")),
    ("gaming-console", ("playstation", "ps5", "ps4", "xbox")),
    ("television", ("bravia", "qled", "oled c", "crystal 4k", "uq7500")),
]


def _normalize_text(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", value.lower()).strip()


def _compact(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", value.lower())


def is_gibberish_model_name(model_name: str) -> str | None:
    """Return an error message if model_name looks meaningless or malformed."""
    trimmed = model_name.strip()
    if len(trimmed) < 2:
        return "Model name must be at least 2 characters long."
    alnum = re.sub(r"[^a-zA-Z0-9]", "", trimmed)
    if len(alnum) < 2:
        return "Please enter a valid alphanumeric device model name."
    if len(set(alnum.lower())) == 1 and len(alnum) >= 3:
        return "Model name appears invalid (repeated characters). Please enter your actual device model."
    return None


def detect_brand_conflict(brand_name: str, model_name: str) -> tuple[str, str] | None:
    """Return (conflicting_brand_slug, conflicting_brand_name) if model clearly belongs to another brand."""
    norm_brand = _normalize_text(brand_name)
    norm_model = _normalize_text(model_name)
    if not norm_model:
        return None

    for sig_slug, sig_name, keywords in BRAND_SIGNATURES:
        if sig_slug in norm_brand or _normalize_text(sig_name) == norm_brand:
            continue
        for kw in keywords:
            if kw in norm_model:
                return (sig_slug, sig_name)
    return None


def detect_category_conflict(category: DeviceCategory, model_name: str) -> str | None:
    """Return expected category slug if model clearly belongs to a different category."""
    norm_model = _normalize_text(model_name)
    cat_slug = category.slug.lower()
    for expected_slug, keywords in CATEGORY_SIGNATURES:
        if expected_slug == cat_slug:
            continue
        for kw in keywords:
            if kw in norm_model:
                return expected_slug
    return None


def suggest_matching_models(
    *,
    category: DeviceCategory,
    brand: Brand | None,
    query: str,
    limit: int = 3,
) -> list[DeviceModel]:
    """Return canonical catalog models closely matching a manually typed model name."""
    if not brand or not query.strip():
        return []
    target = _compact(query)
    if len(target) < 2:
        return []

    candidates = list(
        DeviceModel.objects.filter(category=category, brand=brand, is_active=True)
        .select_related("brand")
    )
    scored: list[tuple[float, DeviceModel]] = []
    for m in candidates:
        comp = _compact(m.name)
        if target in comp or comp in target:
            score = 0.92
        else:
            score = SequenceMatcher(None, target, comp).ratio()
        if score >= 0.62:
            scored.append((score, m))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [m for _, m in scored[:limit]]


def inspect_model_input(
    *,
    category: DeviceCategory,
    brand: Brand | None,
    brand_name: str,
    model_name: str,
    device_model: DeviceModel | None = None,
) -> dict[str, Any]:
    """
    Evaluate model input consistency without raising, returning structured feedback
    for both interactive UI validation and strict API enforcement.
    """
    if device_model is not None:
        if device_model.category_id != category.id:
            return {
                "valid": False,
                "error": f"Model '{device_model.name}' does not belong to category '{category.name}'.",
                "detected_brand": None,
                "suggestions": [],
            }
        if brand and device_model.brand_id != brand.id:
            return {
                "valid": False,
                "error": f"Model '{device_model.name}' belongs to '{device_model.brand.name}', not '{brand.name}'.",
                "detected_brand": {"slug": device_model.brand.slug, "name": device_model.brand.name},
                "suggestions": [],
            }
        return {"valid": True, "error": None, "detected_brand": None, "suggestions": []}

    gibberish_err = is_gibberish_model_name(model_name)
    if gibberish_err:
        return {"valid": False, "error": gibberish_err, "detected_brand": None, "suggestions": []}

    effective_brand = brand.name if brand else brand_name
    conflict = detect_brand_conflict(effective_brand, model_name)
    if conflict:
        sig_slug, sig_name = conflict
        matched_brand = Brand.objects.filter(slug=sig_slug, is_active=True).first()
        return {
            "valid": False,
            "error": f"'{model_name.strip()}' appears to be a {sig_name} model, not {effective_brand}.",
            "detected_brand": {
                "id": str(matched_brand.id) if matched_brand else None,
                "slug": sig_slug,
                "name": sig_name,
            },
            "suggestions": [],
        }

    cat_conflict = detect_category_conflict(category, model_name)
    if cat_conflict:
        expected_cat = DeviceCategory.objects.filter(slug=cat_conflict, is_active=True).first()
        expected_name = expected_cat.name if expected_cat else cat_conflict.replace("-", " ").title()
        return {
            "valid": False,
            "error": f"'{model_name.strip()}' looks like a {expected_name}, not a {category.name}.",
            "detected_brand": None,
            "suggestions": [],
        }

    suggestions = suggest_matching_models(category=category, brand=brand, query=model_name)
    return {
        "valid": True,
        "error": None,
        "detected_brand": None,
        "suggestions": [
            {
                "id": str(s.id),
                "name": s.name,
                "launch_date": s.launch_date.isoformat() if s.launch_date else None,
            }
            for s in suggestions
        ],
    }


def enforce_brand_model_consistency(
    *,
    category: DeviceCategory,
    brand: Brand | None,
    brand_name: str,
    model_name: str,
    device_model: DeviceModel | None = None,
) -> None:
    """Raise DRF ValidationError if model input fails backend consistency checks."""
    result = inspect_model_input(
        category=category,
        brand=brand,
        brand_name=brand_name,
        model_name=model_name,
        device_model=device_model,
    )
    if not result["valid"]:
        raise ValidationError({"model_name": result["error"]})
