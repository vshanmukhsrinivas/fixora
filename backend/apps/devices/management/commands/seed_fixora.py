"""Idempotent seed command for initial Fixora catalogue, service areas, time slots, and optional demo users."""

from datetime import date, time
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils.text import slugify

from apps.accounts.models import User, UserRole
from apps.customers.models import Address, CustomerProfile
from apps.devices.models import (
    Brand,
    DeviceCategory,
    DeviceModel,
    ServiceArea,
    SuggestedIssue,
    TimeSlot,
)
from apps.technicians.models import TechnicianProfile

# (name, icon, supports_onsite, desc, issues: [(title, symptom_code, base_part, base_labour, is_popular)])
CATEGORIES = [
    (
        "Smartphone",
        "smartphone",
        False,
        "Screen replacement, battery, charging port, camera & liquid damage repairs.",
        [
            ("Broken or cracked screen", "DISPLAY", "1800.00", "500.00", True),
            ("Battery draining quickly", "BATTERY", "750.00", "350.00", True),
            ("Charging port problem", "CHARGING_PORT", "550.00", "350.00", True),
            ("Water or liquid damage", "LIQUID_DAMAGE", "900.00", "650.00", False),
            ("Speaker or microphone issue", "AUDIO_MIC", "450.00", "300.00", False),
            ("Camera malfunction", "CAMERA", "1100.00", "400.00", False),
            ("Software problem", "SOFTWARE", "0.00", "450.00", False),
        ],
    ),
    (
        "Tablet",
        "tablet",
        False,
        "Digitizer glass, LCD panels, battery replacement & charging ports.",
        [
            ("Cracked touch glass / display", "DISPLAY", "2200.00", "600.00", True),
            ("Battery not holding charge", "BATTERY", "1250.00", "450.00", True),
            ("Charging port loose", "CHARGING_PORT", "700.00", "400.00", False),
            ("Software / OS freeze", "SOFTWARE", "0.00", "500.00", False),
        ],
    ),
    (
        "Laptop",
        "laptop",
        False,
        "Display panels, keyboards, batteries, thermal paste & motherboard micro-soldering.",
        [
            ("Display problem", "DISPLAY", "3200.00", "700.00", True),
            ("Keyboard malfunction", "KEYBOARD", "1100.00", "500.00", True),
            ("Battery problem", "BATTERY", "1800.00", "450.00", True),
            ("Overheating / loud fan", "OVERHEATING", "350.00", "550.00", True),
            ("Motherboard / no-power issue", "MOTHERBOARD", "2800.00", "1200.00", False),
            ("Operating system problem", "SOFTWARE", "0.00", "650.00", False),
        ],
    ),
    (
        "Desktop / CPU",
        "monitor",
        True,
        "PSU diagnostics, motherboard, GPU/RAM faults, cooling & OS recovery.",
        [
            ("No display / POST failure", "DISPLAY", "900.00", "500.00", True),
            ("Power supply (PSU) failure", "POWER_SUPPLY", "1400.00", "450.00", True),
            ("Thermal throttling / fan noise", "OVERHEATING", "400.00", "400.00", False),
            ("Motherboard / BIOS fault", "MOTHERBOARD", "2200.00", "900.00", False),
            ("OS crash / boot issue", "SOFTWARE", "0.00", "550.00", False),
        ],
    ),
    (
        "Smartwatch",
        "watch",
        False,
        "OLED glass repair, battery swap & crown/sensor calibration.",
        [
            ("Cracked watch screen", "DISPLAY", "1700.00", "500.00", True),
            ("Battery swelling or drain", "BATTERY", "900.00", "400.00", True),
            ("Heart-rate / touch sensor failure", "SENSOR", "750.00", "400.00", False),
            ("Charging dock / pin issue", "CHARGING_PORT", "550.00", "350.00", False),
        ],
    ),
    (
        "Television",
        "tv",
        True,
        "On-site & centre backlight strips, T-Con board & power board repairs.",
        [
            ("No picture / sound only (backlight)", "BACKLIGHT_DISPLAY", "1900.00", "800.00", True),
            ("Power board failure (no standby)", "POWER_BOARD", "1500.00", "700.00", True),
            ("HDMI / Smart OS bootloop", "HDMI_MAINBOARD", "1100.00", "600.00", False),
        ],
    ),
    (
        "Microwave / Oven",
        "flame",
        True,
        "Magnetron, heating element, thermal fuse, touch keypad & turntable repairs.",
        [
            ("Not heating food properly", "HEATING_ELEMENT", "1200.00", "600.00", True),
            ("No power / display dead", "POWER_BOARD", "950.00", "550.00", True),
            ("Touch keypad unresponsive", "TOUCH_KEYPAD", "800.00", "450.00", False),
            ("Turntable stuck or sparking", "TURNTABLE_WAVEGUIDE", "500.00", "400.00", False),
        ],
    ),
    (
        "Washing Machine",
        "waves",
        True,
        "Drain pump, drum bearings, motor assembly, door lock & PCB repairs.",
        [
            ("Water not draining / leaking", "DRAIN_PUMP", "1050.00", "550.00", True),
            ("Drum not spinning / heavy vibration", "MOTOR_DRUM", "1800.00", "750.00", True),
            ("Power / PCB control error", "POWER_PCB", "1600.00", "700.00", False),
            ("Door lock / latch fault", "DOOR_LOCK", "650.00", "400.00", False),
        ],
    ),
    (
        "Gaming Console",
        "gamepad-2",
        False,
        "HDMI port micro-soldering, liquid metal cooling & disc/power repairs.",
        [
            ("HDMI port no signal", "HDMI_PORT", "1300.00", "750.00", True),
            ("Overheating / loud fan", "OVERHEATING", "500.00", "700.00", True),
            ("Power supply / sudden shutoff", "POWER_SUPPLY", "1500.00", "650.00", False),
        ],
    ),
    (
        "Other Electronics",
        "cpu",
        False,
        "Audio systems, monitors, projectors, and specialty gadgets.",
        [
            ("Power / charging failure", "POWER_SUPPLY", "650.00", "400.00", True),
            ("Connector or port repair", "CHARGING_PORT", "500.00", "350.00", False),
            ("General hardware inspection", "MOTHERBOARD", "750.00", "450.00", False),
        ],
    ),
]

# Brand -> Category -> list of (model_name, tier_multiplier, launch_date)
BRANDS_MODELS = {
    "Apple": {
        "Smartphone": [
            ("iPhone 16 Pro Max", "1.45", date(2024, 9, 20)),
            ("iPhone 16 Pro", "1.40", date(2024, 9, 20)),
            ("iPhone 16 Plus", "1.30", date(2024, 9, 20)),
            ("iPhone 16", "1.25", date(2024, 9, 20)),
            ("iPhone 15 Pro Max", "1.40", date(2023, 9, 22)),
            ("iPhone 15 Pro", "1.35", date(2023, 9, 22)),
            ("iPhone 15", "1.20", date(2023, 9, 22)),
            ("iPhone 14 Pro", "1.25", date(2022, 9, 16)),
            ("iPhone 14", "1.15", date(2022, 9, 16)),
            ("iPhone SE (3rd Gen)", "0.90", date(2022, 3, 18)),
            ("iPhone 13 Pro", "1.15", date(2021, 9, 24)),
            ("iPhone 13", "1.00", date(2021, 9, 24)),
            ("iPhone 12", "0.95", date(2020, 10, 23)),
            ("iPhone 11", "0.85", date(2019, 9, 20)),
        ],
        "Laptop": [
            ("MacBook Pro 14 M3", "1.45", date(2023, 11, 7)),
            ("MacBook Air M3", "1.30", date(2024, 3, 8)),
            ("MacBook Air M2", "1.25", date(2022, 7, 15)),
            ("MacBook Air M1", "1.05", date(2020, 11, 17)),
        ],
        "Tablet": [
            ("iPad Pro M4 11", "1.40", date(2024, 5, 15)),
            ("iPad Air 5th Gen", "1.20", date(2022, 3, 18)),
            ("iPad Pro 11 (3rd Gen)", "1.25", date(2021, 5, 21)),
            ("iPad 10th Gen", "1.00", date(2022, 10, 26)),
        ],
        "Smartwatch": [
            ("Apple Watch Series 10", "1.30", date(2024, 9, 20)),
            ("Apple Watch Series 9", "1.25", date(2023, 9, 22)),
            ("Apple Watch Ultra 2", "1.40", date(2023, 9, 22)),
            ("Apple Watch SE (2nd Gen)", "1.00", date(2022, 9, 16)),
        ],
        "Desktop / CPU": [
            ("Mac mini M4", "1.25", date(2024, 11, 8)),
            ("Mac mini M2", "1.15", date(2023, 1, 24)),
        ],
    },
    "Samsung": {
        "Smartphone": [
            ("Galaxy Z Fold 6", "1.50", date(2024, 7, 24)),
            ("Galaxy Z Flip 6", "1.35", date(2024, 7, 24)),
            ("Galaxy A55", "0.95", date(2024, 3, 15)),
            ("Galaxy S24 Ultra", "1.35", date(2024, 1, 31)),
            ("Galaxy S24", "1.20", date(2024, 1, 31)),
            ("Galaxy M34", "0.85", date(2023, 7, 15)),
            ("Galaxy S23 Ultra", "1.25", date(2023, 2, 17)),
            ("Galaxy S23", "1.15", date(2023, 2, 17)),
            ("Galaxy S22", "1.05", date(2022, 2, 25)),
            ("Galaxy S21 FE", "0.95", date(2022, 1, 11)),
        ],
        "Tablet": [
            ("Galaxy Tab S9 Ultra", "1.35", date(2023, 8, 11)),
            ("Galaxy Tab S9", "1.20", date(2023, 8, 11)),
            ("Galaxy Tab A9", "0.90", date(2023, 10, 5)),
        ],
        "Television": [
            ("QLED Q60D 65", "1.35", date(2024, 4, 10)),
            ("Crystal 4K UHD 55", "1.10", date(2023, 5, 1)),
            ("QLED Q60C 65", "1.30", date(2023, 4, 15)),
        ],
        "Smartwatch": [
            ("Galaxy Watch 7", "1.20", date(2024, 7, 24)),
            ("Galaxy Watch 6", "1.10", date(2023, 8, 11)),
        ],
        "Microwave / Oven": [
            ("28L Convection MC28H5025", "1.05", date(2023, 3, 1)),
            ("23L Solo MS23F301", "0.90", date(2021, 6, 15)),
        ],
        "Washing Machine": [
            ("EcoBubble 8kg Front Load", "1.20", date(2024, 2, 1)),
            ("7kg Top Load WA70", "0.95", date(2022, 8, 10)),
        ],
    },
    "Dell": {
        "Laptop": [
            ("XPS 13 (9340)", "1.35", date(2024, 3, 1)),
            ("XPS 13", "1.30", date(2023, 4, 1)),
            ("Latitude 5440", "1.15", date(2023, 5, 15)),
            ("Latitude 5430", "1.10", date(2022, 4, 1)),
            ("Inspiron 15", "1.00", date(2022, 2, 1)),
        ],
        "Desktop / CPU": [
            ("XPS Desktop 8960", "1.25", date(2023, 6, 1)),
            ("OptiPlex 7010", "1.00", date(2023, 3, 1)),
        ],
    },
    "HP": {
        "Laptop": [
            ("Victus 16", "1.15", date(2023, 8, 1)),
            ("Envy x360", "1.20", date(2023, 5, 1)),
            ("Pavilion 15", "1.00", date(2022, 6, 1)),
        ],
        "Desktop / CPU": [
            ("ProDesk 400 G9", "1.00", date(2023, 2, 1)),
            ("Pavilion Tower TP01", "1.05", date(2022, 4, 1)),
        ],
    },
    "Lenovo": {
        "Laptop": [
            ("ThinkPad X1 Carbon Gen 12", "1.35", date(2024, 2, 1)),
            ("ThinkPad X1 Carbon", "1.30", date(2023, 3, 1)),
            ("Legion 5", "1.20", date(2023, 5, 1)),
            ("IdeaPad Slim 5", "0.95", date(2022, 9, 1)),
        ],
        "Tablet": [
            ("Tab P11 Gen 2", "0.95", date(2023, 1, 15)),
        ],
        "Desktop / CPU": [
            ("ThinkCentre M70q", "1.00", date(2023, 4, 1)),
        ],
    },
    "Sony": {
        "Gaming Console": [
            ("PlayStation 5 Slim", "1.30", date(2023, 11, 10)),
            ("PlayStation 5", "1.25", date(2020, 11, 12)),
            ("PlayStation 4 Pro", "1.00", date(2016, 11, 10)),
        ],
        "Television": [
            ("Bravia XR X90L 55", "1.35", date(2023, 6, 1)),
            ("Bravia X75K 43", "1.05", date(2022, 5, 1)),
        ],
    },
    "OnePlus": {
        "Smartphone": [
            ("OnePlus 12", "1.15", date(2024, 1, 23)),
            ("Nord CE 4", "0.85", date(2024, 4, 1)),
            ("OnePlus 11R", "1.00", date(2023, 2, 21)),
            ("OnePlus 10 Pro", "1.05", date(2022, 3, 31)),
        ],
        "Tablet": [
            ("OnePlus Pad 2", "1.15", date(2024, 7, 16)),
            ("OnePlus Pad", "1.05", date(2023, 4, 28)),
        ],
    },
    "LG": {
        "Television": [
            ("OLED C4 55", "1.50", date(2024, 4, 1)),
            ("OLED C3 55", "1.45", date(2023, 4, 1)),
            ("UQ7500 4K 43", "1.05", date(2022, 6, 1)),
        ],
        "Microwave / Oven": [
            ("32L Charcoal Convection", "1.10", date(2023, 5, 1)),
            ("28L NeoChef", "1.00", date(2022, 3, 1)),
        ],
        "Washing Machine": [
            ("8kg AI DD Washer", "1.25", date(2024, 1, 15)),
            ("7kg Direct Drive Front Load", "1.15", date(2022, 7, 1)),
        ],
    },
    "IFB": {
        "Microwave / Oven": [
            ("30L Rotisserie Convection", "1.05", date(2023, 4, 1)),
            ("20L Solo 20PM", "0.85", date(2021, 9, 1)),
        ],
        "Washing Machine": [
            ("Senator Plus 8kg Front Load", "1.15", date(2023, 6, 1)),
            ("Diva Aqua 6.5kg", "0.95", date(2021, 8, 1)),
        ],
    },
    "Bosch": {
        "Washing Machine": [
            ("Serie 6 8kg Front Load", "1.25", date(2023, 8, 1)),
            ("Serie 4 7kg Front Load", "1.10", date(2022, 3, 1)),
        ],
    },
    "Whirlpool": {
        "Microwave / Oven": [
            ("Magicook Pro 29L", "1.00", date(2023, 2, 1)),
        ],
        "Washing Machine": [
            ("360 Bloomwash Pro 7.5kg", "1.05", date(2023, 5, 1)),
        ],
    },
    "Google": {
        "Smartphone": [
            ("Pixel 9 Pro", "1.30", date(2024, 8, 22)),
            ("Pixel 9", "1.20", date(2024, 8, 22)),
            ("Pixel 8a", "1.00", date(2024, 5, 14)),
            ("Pixel 8 Pro", "1.20", date(2023, 10, 12)),
            ("Pixel 8", "1.10", date(2023, 10, 12)),
            ("Pixel 7a", "0.95", date(2023, 5, 11)),
        ],
        "Smartwatch": [
            ("Pixel Watch 3", "1.20", date(2024, 9, 10)),
            ("Pixel Watch 2", "1.05", date(2023, 10, 12)),
        ],
    },
    "Xiaomi": {
        "Smartphone": [
            ("Xiaomi 14 Ultra", "1.30", date(2024, 2, 25)),
            ("Xiaomi 14", "1.15", date(2024, 2, 25)),
            ("Redmi Note 13 Pro", "0.90", date(2024, 1, 10)),
            ("Poco X6 Pro", "0.95", date(2024, 1, 11)),
            ("Redmi Note 12", "0.80", date(2023, 1, 11)),
        ],
        "Television": [
            ("Xiaomi Smart TV X 55", "1.00", date(2023, 9, 1)),
        ],
    },
    "Panasonic": {
        "Microwave / Oven": [
            ("27L Inverter Convection", "1.05", date(2023, 3, 15)),
        ],
        "Other Electronics": [
            ("LUMIX Audio / Home Receiver", "1.00", date(2022, 11, 1)),
        ],
    },
}

SERVICE_AREAS = [
    ("Bengaluru", "Karnataka", "560001", True, True),
    ("Bengaluru", "Karnataka", "560034", True, True),
    ("Bengaluru", "Karnataka", "560102", True, False),
    ("Hyderabad", "Telangana", "500081", True, True),
    ("Hyderabad", "Telangana", "500032", True, False),
    ("Mumbai", "Maharashtra", "400001", True, True),
    ("Pune", "Maharashtra", "411001", True, False),
]

TIME_SLOTS = [
    ("09:00 AM - 12:00 PM", time(9, 0), time(12, 0), 12),
    ("12:00 PM - 03:00 PM", time(12, 0), time(15, 0), 12),
    ("03:00 PM - 06:00 PM", time(15, 0), time(18, 0), 12),
    ("06:00 PM - 08:30 PM", time(18, 0), time(20, 30), 8),
]


class Command(BaseCommand):
    help = "Seed Fixora initial device categories, brands, models, issues, service areas, time slots, and optional demo users."

    def add_arguments(self, parser):
        parser.add_argument(
            "--with-demo-users",
            action="store_true",
            help="Also create local development demo Admin, Technician, and Customer accounts.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        category_map: dict[str, DeviceCategory] = {}
        for idx, (name, icon, onsite, desc, issues) in enumerate(CATEGORIES, start=1):
            cat, _ = DeviceCategory.objects.update_or_create(
                slug=slugify(name),
                defaults={
                    "name": name,
                    "icon_name": icon,
                    "supports_onsite": onsite,
                    "starting_price": None,
                    "description": desc,
                    "display_order": idx,
                    "is_active": True,
                },
            )
            category_map[name] = cat
            for title, symptom_code, base_part, base_labour, is_pop in issues:
                SuggestedIssue.objects.update_or_create(
                    category=cat,
                    title=title,
                    defaults={
                        "symptom_code": symptom_code,
                        "base_part_cost": Decimal(base_part),
                        "base_labour_cost": Decimal(base_labour),
                        "estimated_starting_price": None,
                        "is_popular": is_pop,
                        "is_active": True,
                    },
                )

        for brand_name, cat_models in BRANDS_MODELS.items():
            brand, _ = Brand.objects.get_or_create(
                slug=slugify(brand_name),
                defaults={"name": brand_name, "is_active": True},
            )
            for cat_name, models_list in cat_models.items():
                cat = category_map.get(cat_name)
                if not cat:
                    continue
                for model_name, tier_mult, launch_dt in models_list:
                    DeviceModel.objects.update_or_create(
                        category=cat,
                        brand=brand,
                        name=model_name,
                        defaults={
                            "tier_multiplier": Decimal(tier_mult),
                            "launch_date": launch_dt,
                            "is_active": True,
                        },
                    )

        areas = []
        for city, state, postal, doorstep, onsite in SERVICE_AREAS:
            area, _ = ServiceArea.objects.update_or_create(
                postal_code=postal,
                defaults={
                    "city": city,
                    "state": state,
                    "is_doorstep_supported": doorstep,
                    "is_onsite_supported": onsite,
                    "is_active": True,
                },
            )
            areas.append(area)

        for label, start_t, end_t, cap in TIME_SLOTS:
            TimeSlot.objects.update_or_create(
                label=label,
                defaults={
                    "start_time": start_t,
                    "end_time": end_t,
                    "max_bookings_per_day": cap,
                    "is_active": True,
                },
            )

        if options.get("with_demo_users"):
            admin_user, created = User.objects.get_or_create(
                email="admin@fixora.local",
                defaults={
                    "full_name": "Fixora Admin",
                    "phone": "+919000000001",
                    "role": UserRole.ADMIN,
                    "is_staff": True,
                    "is_superuser": True,
                    "is_verified": True,
                },
            )
            if created:
                admin_user.set_password("FixoraAdmin@123")
                admin_user.save()

            tech_user, created = User.objects.get_or_create(
                email="tech@fixora.local",
                defaults={
                    "full_name": "Aarav Sharma",
                    "phone": "+919000000002",
                    "role": UserRole.TECHNICIAN,
                    "is_verified": True,
                },
            )
            if created:
                tech_user.set_password("FixoraTech@123")
                tech_user.save()
            tech_profile, _ = TechnicianProfile.objects.get_or_create(
                user=tech_user,
                defaults={
                    "employee_code": "TECH-001",
                    "years_experience": 6,
                    "bio": "Certified L3 electronics & appliance specialist.",
                    "is_available": True,
                    "max_concurrent_jobs": 6,
                },
            )
            tech_profile.skills.set(list(category_map.values()))
            tech_profile.service_areas.set([a for a in areas if a.city == "Bengaluru"])

            tech2_user, created = User.objects.get_or_create(
                email="tech2@fixora.local",
                defaults={
                    "full_name": "Rohan Verma",
                    "phone": "+919000000005",
                    "role": UserRole.TECHNICIAN,
                    "is_verified": True,
                },
            )
            if created:
                tech2_user.set_password("FixoraTech@123")
                tech2_user.save()
            tech2_profile, _ = TechnicianProfile.objects.get_or_create(
                user=tech2_user,
                defaults={
                    "employee_code": "TECH-002",
                    "years_experience": 5,
                    "bio": "Hyderabad & South regional electronics repair engineer.",
                    "is_available": True,
                    "max_concurrent_jobs": 6,
                },
            )
            tech2_profile.skills.set(list(category_map.values()))
            tech2_profile.service_areas.set([a for a in areas if a.city == "Hyderabad"])

            sup_user, created = User.objects.get_or_create(
                email="supervisor@fixora.local",
                defaults={
                    "full_name": "Vikram Rao",
                    "phone": "+919000000004",
                    "role": UserRole.SUPERVISOR,
                    "is_verified": True,
                },
            )
            if created:
                sup_user.set_password("FixoraSup@123")
                sup_user.save()

            cust_user, created = User.objects.get_or_create(
                email="customer@fixora.local",
                defaults={
                    "full_name": "Priya Nair",
                    "phone": "+919000000003",
                    "role": UserRole.CUSTOMER,
                    "is_verified": True,
                },
            )
            if created:
                cust_user.set_password("FixoraCust@123")
                cust_user.save()
            CustomerProfile.objects.get_or_create(user=cust_user)
            Address.objects.get_or_create(
                customer=cust_user,
                postal_code="560001",
                defaults={
                    "label": "Home",
                    "recipient_name": "Priya Nair",
                    "phone": "+919000000003",
                    "line1": "42 MG Road, Indiranagar",
                    "city": "Bengaluru",
                    "state": "Karnataka",
                    "is_default": True,
                },
            )

        self.stdout.write(self.style.SUCCESS("Fixora catalogue seeded successfully."))
