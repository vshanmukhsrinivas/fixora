# Fixora — Campus Interview & System Design Walkthrough Guide

Use this guide as you study the codebase slowly before campus placement interviews. Every concept below maps directly to real files in this repository so you can explain **what** was built, **why** that design was chosen, and **where** it is implemented.

---

## 1. High-Level Architecture (How to Pitch Fixora in 60 Seconds)

> "Fixora is a role-based electronics repair lifecycle platform with Customers, Technicians, and Administrators. The frontend is a React + TypeScript SPA using TanStack Query for server-state caching and Axios interceptors for automatic JWT refresh. The backend is a modular Django REST Framework API backed by PostgreSQL and Celery/Redis. The key engineering invariant is an **approval-first Finite State Machine**: repair work is blocked at the database transaction level until the customer approves an itemized, versioned quotation."

---

## 2. MNC Engineering Patterns Implemented (And Where to Find Them)

### A. Layered Architecture: Views vs. Service Layer
- **Why interviewers ask:** Putting business logic inside views or serializers makes code hard to test and reuse across REST endpoints, Celery tasks, and management commands.
- **Where in Fixora:**
  - `backend/apps/repairs/services.py` (`create_repair_request`, `transition_repair_status`)
  - `backend/apps/quotations/services.py` (`create_quotation`, `respond_to_quotation`)
  - `backend/apps/payments/services.py` (`create_payment_order`, `verify_payment_signature`, `refund_payment`)
  - `backend/apps/assignments/services.py` (`assign_technician`, `respond_to_assignment`)
- **Interview answer:** Views handle HTTP parsing, auth, and serialization; all state transitions, locking, and multi-model mutations live in `services.py` wrapped in `@transaction.atomic`.

### B. Finite State Machine (FSM) + Business Invariant Gate
- **Why interviewers ask:** "How do you prevent invalid status jumps or concurrent race conditions?"
- **Where in Fixora:** `backend/apps/repairs/state_machine.py` + `transition_repair_status()` in `backend/apps/repairs/services.py`.
- **How it works:**
  1. `ALLOWED_TRANSITIONS` defines the directed graph of valid transitions across 17 statuses (`REQUEST_SUBMITTED` → ... → `CLOSED`, plus exception states).
  2. `RepairRequest.objects.select_for_update()` acquires a PostgreSQL row-level lock inside `transaction.atomic()` so two concurrent requests cannot corrupt state.
  3. Attempting to transition into `REPAIR_IN_PROGRESS` raises `BusinessRuleViolation` unless `repair.is_quotation_approved` and an active `APPROVED` quotation exist.
  4. Every transition inserts an immutable row into `RepairStatusHistory` with actor, timestamp, and note.

### C. Versioned Quotations & Fixed-Precision Money Math
- **Why interviewers ask:** "Why shouldn't you overwrite a quotation or use `float` for currency?"
- **Where in Fixora:** `backend/apps/quotations/models.py` and `backend/apps/quotations/services.py`.
- **How it works:**
  - Every price uses `DecimalField(max_digits=10, decimal_places=2)` and `Decimal` with `ROUND_HALF_UP` (avoiding IEEE-754 floating point rounding bugs like `0.1 + 0.2 != 0.3`).
  - Issuing a revised quotation atomically marks prior quotations `SUPERSEDED`, increments `version`, resets `repair.is_quotation_approved = False`, and forces fresh customer approval while preserving full audit history.

### D. Cryptographic Payment Verification & Immutable Invoices
- **Why interviewers ask:** "How do you prevent a malicious user from faking a payment success callback?"
- **Where in Fixora:** `backend/apps/payments/services.py` (`verify_payment_signature`).
- **How it works:**
  - The server creates the order (`create_payment_order`) using server-side quotation totals (never trusting client-submitted amounts).
  - On callback, the backend computes `HMAC-SHA256(key_secret, f"{order_id}|{payment_id}")` and compares via constant-time `hmac.compare_digest()` to prevent timing attacks.
  - Only after verification succeeds does it create an `Invoice` with an immutable JSON snapshot of the line items (so future catalog/tax edits never alter historical invoices).

### E. Security: JWT Rotation, RBAC, Private File Serving, and Log Redaction
- **JWT Rotation & Blacklisting:** `backend/config/settings/base.py` (`ROTATE_REFRESH_TOKENS=True`, `BLACKLIST_AFTER_ROTATION=True`) + `LogoutView` in `backend/apps/accounts/views.py`.
- **Frontend Silent Refresh Queue:** `frontend/src/api/client.ts` queues concurrent `401` requests during a token refresh so only one `/auth/refresh/` call runs and all queued requests retry seamlessly.
- **Object-Level Authorization:** Customers only see their own repairs/invoices (`get_queryset`), Technicians only see assigned repairs, and private uploaded images are served via `PrivateRepairImageFileView` (`backend/apps/repairs/views.py`) and fetched via `AuthorizedImage` (`frontend/src/components/shared/AuthorizedImage.tsx`) instead of public media URLs.
- **PII & Secret Redaction in Logs:** `backend/common/logging.py` (`SensitiveDataFilter`, `JsonLogFormatter`) strips passwords, tokens, and payment signatures before emitting structured JSON logs with `X-Request-ID` correlation IDs (`backend/common/middleware.py`).
- **Single-Use Hashed Password Reset Tokens:** `PasswordResetToken` (`backend/apps/accounts/models.py`) stores `SHA-256(token)` rather than raw tokens—even if the database is leaked, reset tokens cannot be replayed.

### F. Idempotent Notifications & Async Processing
- **Why interviewers ask:** "What happens if a retry or network blip triggers the same event twice?"
- **Where in Fixora:** `backend/apps/notifications/models.py` (`idempotency_key` unique constraint) and `backend/apps/notifications/services.py` (`create_notification`) + `tasks.py` (Celery task with `max_retries=3`).

---

## 3. Common Interview Questions & Quick Answers

1. **Q: Why did you choose PostgreSQL over MongoDB for Fixora?**  
   *A:* Repairs involve strict relational integrity across users, devices, versioned quotations, line items, payments, and invoices, plus ACID transactions with `select_for_update()` row locking for state transitions and financial records.

2. **Q: Why store an `address_snapshot` and invoice `line_items` JSON instead of only foreign keys?**  
   *A:* If a customer edits or deletes a saved address six months later, historical repair records and legal invoices must still reflect the exact address and itemized breakdown at the time of service.

3. **Q: How does your React frontend stay synchronized with Django?**  
   *A:* Strict TypeScript interfaces in `frontend/src/types/api.ts` mirror DRF serializers, and TanStack Query manages caching, background refetching, and targeted `invalidateQueries` after mutations.
