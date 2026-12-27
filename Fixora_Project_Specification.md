# Fixora — Electronics Repair Booking & Management Platform

## 1. Project Overview

**Project name:** Fixora  
**Project type:** Full-stack web application  
**Domain:** Electronics repair and service management  
**Primary users:** Customers, repair technicians, and administrators

Fixora is an online platform that allows customers to book repairs for electronic gadgets, receive diagnosis reports and quotations, approve repair work, track progress, and pay for completed services. Technicians manage assigned jobs, while administrators oversee the platform, service catalogue, technicians, requests, and payments.

### Problem Statement

Traditional repair services can require customers to visit a repair centre just to explain a problem. Customers may also have limited visibility into diagnosis, pricing, repair progress, and delivery. Repair centres often manage bookings and technician assignments manually.

Fixora aims to centralize the process in one platform, improving convenience, transparency, and operational management.

### Objectives

1. Let customers submit repair requests online.
2. Support both doorstep pickup/delivery and walk-in service.
3. Give technicians tools to inspect devices and manage repair jobs.
4. Require customer approval of quotations before repair work begins.
5. Provide clear repair status tracking and notifications.
6. Give administrators centralized management and reporting tools.

---

## 2. User Roles and Permissions

### 2.1 Customer

Customers should be able to:

- Register, log in, log out, and reset their password.
- Manage their profile, contact details, and saved addresses.
- Browse supported device categories and repair services.
- Submit a repair request with device details and issue description.
- Upload multiple photos of the device or damage.
- Choose doorstep pickup/delivery or walk-in service.
- Select a preferred date and available time slot.
- View their repair requests and current status.
- View diagnosis reports and repair quotations.
- Approve or reject a quotation, or request clarification.
- Track repair progress through a timestamped timeline.
- Make payments and view payment history.
- Download invoices.
- Review completed repairs and raise support requests.

Customers must only be able to access their own personal information and repair requests.

### 2.2 Repair Technician

Technicians should have a dedicated dashboard and be able to:

- View jobs assigned to them.
- Accept or reject assignments, subject to platform policy.
- View customer contact and device information needed for the job.
- Review the customer's issue description and uploaded images.
- Record inspection findings and diagnosis reports.
- Add required replacement parts and estimated labour.
- Submit repair quotations.
- Update repair status and add progress notes.
- Upload relevant inspection or repair images.
- Mark jobs ready for quality check or completion.
- View their active and completed job history.

Technicians must only access jobs assigned to them and the customer information necessary to perform those jobs.

### 2.3 Administrator

Administrators should be able to:

- View platform statistics and operational summaries.
- Manage customers and technician accounts.
- Create, update, and deactivate technicians.
- Manage device categories, brands, models, and repair services.
- Configure service areas, time slots, and pricing.
- View and manage all repair requests.
- Assign or reassign technicians.
- Review quotations and repair progress.
- Manage payments, refunds, and disputes.
- Review customer feedback and support complaints.
- View reports on bookings, completion rates, and revenue.

Build a custom administrator dashboard in the frontend. Django Admin can also be enabled as an additional internal management interface.

---

## 3. Core Functional Requirements

### 3.1 Authentication and Account Management

- Customer registration and login.
- Secure password hashing.
- JWT-based API authentication.
- Password reset and, optionally, email verification.
- Role-based access control for customers, technicians, and administrators.
- Profile and address management.
- Backend authorization on every protected endpoint.

Use Django's user and permission system where appropriate. Do not rely on frontend role checks as the security boundary.

### 3.2 Gadget Repair Booking

The repair booking flow should be a guided, multi-step process.

**Step 1 — Select a device category**

Initial categories:

- Smartphone
- Laptop
- Tablet
- Desktop computer
- Smartwatch
- Gaming console
- Television
- Other electronics

**Step 2 — Enter device details**

- Brand
- Model
- Approximate device age (optional)
- Warranty status (optional)
- Serial number (optional; collect only when genuinely needed)

**Step 3 — Describe the problem**

Provide suggested issues based on device category, plus a custom description field.

Examples for smartphones:

- Broken or cracked screen
- Battery draining quickly
- Charging port problem
- Water or liquid damage
- Speaker or microphone issue
- Camera malfunction
- Software problem

Examples for laptops:

- Display problem
- Keyboard malfunction
- Battery problem
- Overheating
- Motherboard issue
- Operating system problem

**Step 4 — Upload images**

- Allow multiple image uploads.
- Validate file type and size on the server.
- Store files in object storage rather than directly in the relational database.
- Restrict access to private customer uploads.

**Step 5 — Choose service type**

- Doorstep pickup and delivery
- Walk-in at a repair centre
- On-site repair, if supported for that service

**Step 6 — Schedule service**

- Choose a supported date and time slot.
- Provide or select a pickup/service address where applicable.
- Confirm contact details.
- Validate service availability and address coverage.

**Step 7 — Review and submit**

- Show a summary before submission.
- Create a unique, human-readable repair request reference.
- Display confirmation and next steps.

### 3.3 Repair Status and Tracking

Use a controlled set of repair statuses. Suggested workflow:

1. `REQUEST_SUBMITTED`
2. `UNDER_REVIEW`
3. `TECHNICIAN_ASSIGNED`
4. `DEVICE_RECEIVED`
5. `DIAGNOSIS_IN_PROGRESS`
6. `QUOTATION_SENT`
7. `CUSTOMER_APPROVAL_PENDING`
8. `REPAIR_IN_PROGRESS`
9. `AWAITING_SPARE_PARTS`
10. `QUALITY_CHECK`
11. `REPAIR_COMPLETED`
12. `READY_FOR_DELIVERY`
13. `DELIVERED`
14. `CLOSED`

Additional terminal or exception states may include:

- `REJECTED`
- `CANCELLED`
- `REPAIR_NOT_POSSIBLE`

Define valid status transitions in backend business logic. Record every transition with its timestamp, actor, and optional note. Customers should see a clear visual progress timeline.

### 3.4 Diagnosis and Quotation

After inspecting the device, the technician should submit:

- Diagnosis summary
- Identified faults
- Recommended repair
- Required replacement parts
- Parts cost
- Labour charges
- Taxes and other applicable charges
- Total estimated cost
- Estimated completion date
- Quotation validity, if applicable

Customer actions:

- Approve quotation
- Reject quotation
- Request clarification

**Business rule:** Repair work must not begin until the customer has approved the current quotation.

If the price or scope changes, create a revised quotation and obtain approval again. Preserve previous quotation versions for auditability.

### 3.5 Payments and Invoices

- Integrate a payment gateway such as Razorpay.
- Support payment methods offered by the configured gateway, including UPI and cards where available.
- Track pending, successful, failed, and refunded transactions.
- Verify payment results on the backend using gateway signatures or server-to-server verification.
- Never trust a frontend success redirect as proof of payment.
- Generate invoices with repair reference, customer details, itemized charges, taxes, and payment information.
- Allow customers to view and download invoices.
- Define whether payment is collected upfront, after quotation approval, or on completion.

### 3.6 Notifications

Provide in-app notifications for important events:

- Request submitted
- Technician assigned
- Device received
- Diagnosis completed
- Quotation available
- Quotation approved or rejected
- Repair started
- Spare parts delay
- Repair completed
- Device ready for delivery
- Payment received

Email notifications can be added for key events. WhatsApp notifications can be considered as a later integration. Avoid sending duplicate notifications when a status update is retried.

### 3.7 Reviews and Support

- Customers can review a completed repair.
- Use a rating scale and optional written feedback.
- Prevent duplicate reviews for the same repair unless an edit flow is supported.
- Allow customers to raise a complaint or support request.
- Administrators can review and update complaint status.

---

## 4. Pages and User Experience

The interface should be modern, minimal, accessible, responsive, and consistent across desktop, tablet, and mobile.

### 4.1 Public Pages

**Home page**

- Hero section with a clear value proposition.
- Primary call to action: Book a Repair.
- Supported device categories.
- How It Works section.
- Popular repair services.
- Why Choose Fixora section.
- Customer testimonials.
- Frequently asked questions.
- Contact details and footer.

**Services page**

- Supported device categories and brands.
- Common repair issues.
- Service descriptions.
- Starting prices only where pricing is reliable and configured.
- Book Now actions.

**About page**

- Company introduction.
- Mission and vision.
- Service process and guarantees, if offered.

**Contact page**

- Contact form.
- Support email and phone.
- Repair centre information, where applicable.

### 4.2 Customer Dashboard

Show:

- Welcome message.
- Total repair requests.
- Active repairs.
- Completed repairs.
- Quotations awaiting approval.
- Recent repair activity.
- Quick Book Repair action.

**My Repairs page**

- Repair reference
- Device and model
- Request date
- Service type
- Assigned technician, when assigned
- Current status
- Latest quotation amount, when available
- Link to repair details

**Repair Details page**

- Repair summary
- Status timeline
- Diagnosis report
- Quotation breakdown and approval actions
- Technician information, when appropriate
- Uploaded images
- Payment and invoice details
- Support/complaint link

**Profile page**

- Personal details
- Saved addresses
- Contact details
- Password management

### 4.3 Technician Dashboard

- Assigned jobs overview
- New or pending assignments
- Active repairs
- Completed repairs
- Job details and customer-provided issue information
- Diagnosis and quotation forms
- Status update controls
- Parts requirements
- Work history

### 4.4 Administrator Dashboard

- Total customers
- Total technicians
- Total repair requests
- Pending requests
- Active repairs
- Completed repairs
- Revenue overview
- Repair request management
- Technician management and assignment
- Service catalogue and pricing management
- Payments and refunds
- Customer feedback and complaints
- Operational reports and analytics

Use real API/database data in production dashboards; do not leave hardcoded demo statistics.

---

## 5. Final Technology Stack

### Frontend

| Area | Technology |
|---|---|
| Framework | React |
| Build tool | Vite |
| Language | TypeScript |
| Styling | Tailwind CSS |
| UI components | shadcn/ui |
| Routing | React Router |
| Server state and API caching | TanStack Query |
| HTTP client | Axios |
| Form handling | React Hook Form |
| Validation | Zod |

### Backend

| Area | Technology |
|---|---|
| Language | Python |
| Framework | Django |
| API layer | Django REST Framework |
| Authentication | Django authentication + Simple JWT |
| ORM | Django ORM |
| API documentation | drf-spectacular (OpenAPI) |
| Background jobs | Celery |
| Real-time features, if needed | Django Channels |

### Data and Infrastructure

| Area | Technology |
|---|---|
| Relational database | PostgreSQL |
| Cache / task broker | Redis |
| Image and file storage | AWS S3 or Cloudinary |
| Payments | Razorpay |
| Email | Resend or another SMTP/API provider |
| Containers | Docker and Docker Compose |
| Version control | Git and GitHub |
| Frontend hosting | Vercel or equivalent |
| Backend hosting | AWS, Render, or equivalent |
| CI/CD | GitHub Actions |

**Architecture principle:** React is responsible for presentation and client-side interactions. Django/DRF owns business logic, validation, authorization, and data access. PostgreSQL is the system of record.

The frontend should communicate with Django through versioned REST APIs under `/api/v1/`.

---

## 6. Backend Application Structure

Suggested Django project structure:

```text
backend/
├── config/
│   ├── settings/
│   │   ├── base.py
│   │   ├── development.py
│   │   └── production.py
│   ├── urls.py
│   ├── asgi.py
│   └── wsgi.py
│
├── apps/
│   ├── accounts/
│   ├── customers/
│   ├── technicians/
│   ├── devices/
│   ├── repairs/
│   ├── assignments/
│   ├── diagnosis/
│   ├── quotations/
│   ├── payments/
│   ├── tracking/
│   ├── notifications/
│   ├── reviews/
│   └── dashboard/
│
├── common/
├── tests/
├── manage.py
├── requirements/
└── Dockerfile
```

Each app should contain only the layers it needs, such as:

- `models.py` — database models
- `serializers.py` — API serialization and validation
- `views.py` — API endpoints
- `urls.py` — routes
- `permissions.py` — access rules
- `services.py` — business operations
- `tests/` — unit and API tests

Keep business rules out of large view functions. Use service functions/classes for operations such as quotation approval, repair status transitions, payment confirmation, and technician assignment.

### Suggested API endpoints

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/v1/auth/register/` | POST | Register |
| `/api/v1/auth/login/` | POST | Login |
| `/api/v1/auth/refresh/` | POST | Refresh access token |
| `/api/v1/repairs/` | GET | List permitted repair requests |
| `/api/v1/repairs/` | POST | Create repair request |
| `/api/v1/repairs/{id}/` | GET | Retrieve repair details |
| `/api/v1/quotations/{id}/approve/` | POST | Approve quotation |
| `/api/v1/quotations/{id}/reject/` | POST | Reject quotation |
| `/api/v1/technicians/jobs/` | GET | View technician's assigned jobs |
| `/api/v1/admin/analytics/` | GET | Admin analytics |

Apply role- and object-level permissions to every relevant endpoint. The examples above are an initial API outline, not a complete contract.

---

## 7. Database Design — Main Entities

Create a normalized relational model. The following are the main entities to consider:

1. **User** — authentication identity and role.
2. **CustomerProfile** — customer-specific profile data.
3. **TechnicianProfile** — technician skills, availability, and service area.
4. **Address** — customer pickup and service addresses.
5. **DeviceCategory** — smartphone, laptop, tablet, etc.
6. **Brand** — device manufacturer.
7. **DeviceModel** — model information linked to a brand/category.
8. **CustomerDevice** — a customer's device details.
9. **RepairRequest** — primary booking and service request.
10. **RepairIssue** — one or more reported problems.
11. **RepairAssignment** — technician assignment history.
12. **Diagnosis** — technician inspection report.
13. **Quotation** — versioned repair estimate and approval state.
14. **QuotationItem** — labour, parts, taxes, and other line items.
15. **RepairStatusHistory** — status changes, timestamps, actor, and notes.
16. **Payment** — gateway references, amount, and payment status.
17. **Invoice** — invoice number and billing details.
18. **Review** — customer rating and feedback.
19. **Notification** — in-app notification records.
20. **SupportTicket** — customer complaints and support requests.

Use database constraints and transactions for important operations. Store money using fixed-precision decimal fields, not floating-point values. Store timestamps consistently and display them in the user's local timezone.

---

## 8. Security and Quality Requirements

### Security

- Use secure password hashing through Django's password hashers.
- Use HTTPS in production.
- Configure JWT access and refresh token lifetimes appropriately.
- Protect refresh-token handling and logout/revocation flows.
- Enforce role-based and object-level authorization on the backend.
- Validate all request data on the server.
- Validate uploaded file types, sizes, and access permissions.
- Keep secrets and API keys in environment variables or a secret manager.
- Configure CORS for known frontend origins only.
- Apply rate limiting to sensitive endpoints such as login and password reset.
- Verify payment gateway callbacks/signatures server-side.
- Prevent customers from viewing other customers' repairs.
- Prevent technicians from accessing jobs not assigned to them.
- Log important administrative and financial actions without logging passwords, tokens, or sensitive payment data.

### Non-functional requirements

- Responsive design.
- Accessible forms and controls.
- Useful loading, empty, success, and error states.
- Pagination and filtering for large lists.
- Consistent API error responses.
- Automated tests for critical business workflows.
- Database backup and recovery plan.
- Structured application logging.
- Maintainable and documented code.

---

## 9. Development Roadmap

Build incrementally and verify each phase before moving on.

### Phase 1 — Project foundation and UI

- Create GitHub repository and project structure.
- Set up React + Vite + TypeScript.
- Set up Django + DRF.
- Configure PostgreSQL and environment variables.
- Establish API conventions and frontend design system.
- Build responsive public pages using realistic temporary data.

**Deliverable:** Running frontend and backend foundations.

### Phase 2 — Authentication and roles

- Implement registration and login.
- Configure JWT authentication.
- Implement customer, technician, and admin roles.
- Add protected routes in React.
- Enforce permissions in Django.
- Build role-specific dashboard layouts.

**Deliverable:** Users can authenticate and see the correct dashboard.

### Phase 3 — Device catalogue and booking

- Build device category, brand, and model management.
- Build multi-step repair booking.
- Add image uploads.
- Implement doorstep and walk-in service selection.
- Add address and time-slot validation.
- Create repair requests in PostgreSQL.

**Deliverable:** A customer can submit and view a repair request.

### Phase 4 — Technician workflow

- Build technician profiles.
- Implement assignment and reassignment.
- Build technician job dashboard.
- Add diagnosis submission.
- Add repair status transitions and history.

**Deliverable:** A technician can manage an assigned repair.

### Phase 5 — Quotations and customer approval

- Implement quotation creation and versioning.
- Add itemized costs.
- Add customer approval, rejection, and clarification flows.
- Prevent repair from starting before approval.
- Handle revised quotations.

**Deliverable:** End-to-end diagnosis and quotation approval workflow.

### Phase 6 — Payments and notifications

- Integrate Razorpay in test mode.
- Implement server-side payment verification.
- Add payment records and invoice generation.
- Add in-app and email notifications.
- Test failure, retry, and refund scenarios.

**Deliverable:** A complete payment and notification flow.

### Phase 7 — Admin, quality, and deployment

- Complete admin analytics and management screens.
- Add search, filtering, and pagination.
- Add reviews and support tickets.
- Write automated tests for critical flows.
- Dockerize frontend/backend and supporting services.
- Configure production environment and deployment.
- Add monitoring, backups, and documentation.

**Deliverable:** A deployed, tested application.

---

## 10. Future Enhancements

Keep these out of the initial MVP unless the core workflows are already stable.

- AI-assisted classification of reported device issues.
- AI-based preliminary repair cost estimation, clearly labelled as an estimate.
- Technician recommendations based on location, skills, and workload.
- Live pickup and delivery tracking.
- WhatsApp notifications.
- Spare-parts inventory management.
- Technician performance analytics.
- Repair warranty tracking.
- Multi-branch repair-centre support.
- Customer support chatbot.

AI-generated diagnosis or pricing must never be presented as a confirmed technician diagnosis or guaranteed quotation.

---

## 11. MVP Scope and Acceptance Criteria

The first usable release should include:

- Public landing and services pages.
- Customer registration and login.
- Customer profile and address management.
- Device selection and repair booking.
- Image uploads.
- Customer repair dashboard.
- Technician dashboard.
- Admin management dashboard.
- Technician assignment.
- Diagnosis submission.
- Quotation creation and customer approval.
- Repair status timeline.

### MVP acceptance criteria

The MVP is considered functional when:

1. A customer can register, log in, and submit a repair request.
2. The request is persisted in PostgreSQL and receives a unique reference.
3. An administrator can view the request and assign a technician.
4. The assigned technician can view the job and submit a diagnosis.
5. The technician can create a quotation.
6. The customer can approve or reject the quotation.
7. The backend prevents repair work from being marked in progress before approval.
8. Status changes are recorded with timestamps and shown to the customer.
9. Each role is prevented from accessing data outside its permissions.
10. The application works on mobile and desktop.

Payments and advanced notifications can follow after this MVP workflow is reliable.

---

## 12. Vibe-Coding Guidelines

The project will be developed with AI coding tools, but implementation should remain incremental and reviewable.

1. Treat this specification as the initial source of truth.
2. Ask the coding agent to inspect the existing repository before making changes.
3. Implement one phase or cohesive feature at a time.
4. Ask for a short implementation plan before substantial changes.
5. Do not allow the agent to replace the chosen stack without approval.
6. Keep frontend API types aligned with the Django API contracts.
7. Never use hardcoded production data or fake success responses.
8. Ask the agent to write tests for critical business rules.
9. Run the application and verify each workflow before continuing.
10. Keep `.env` files and secrets out of Git.
11. Maintain a README with setup, architecture, environment variables, and commands.
12. Use Git commits after each completed milestone.

### Definition of Done for a feature

A feature is complete only when:

- The UI is implemented and responsive.
- The backend endpoint and validation work.
- Database changes are migrated.
- Authentication and authorization are enforced.
- Loading, empty, success, and error states are handled.
- Relevant tests pass.
- The complete workflow has been manually verified.

---

## 13. Final Project Vision

Fixora should feel like a real electronics repair service platform, not a static college-project demo.

It should provide a smooth customer experience, an efficient technician workflow, and meaningful administrative control. The central differentiator is a transparent, approval-based repair lifecycle: booking → assignment → diagnosis → quotation → customer approval → repair → quality check → delivery.

**Final technology decision:**

- **Frontend:** React + Vite + TypeScript
- **UI:** Tailwind CSS + shadcn/ui
- **Backend:** Python + Django + Django REST Framework
- **Database:** PostgreSQL
- **Authentication:** Django authentication + JWT
- **Background jobs:** Celery + Redis
- **Storage:** AWS S3 or Cloudinary
- **Payments:** Razorpay
- **Containerization:** Docker
- **Version control:** Git + GitHub

Build the MVP first, make its complete repair workflow reliable, and then expand into payments, notifications, AI features, and advanced operations.
