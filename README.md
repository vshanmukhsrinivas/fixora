# Fixora — Electronics Repair Booking & Management Platform

Fixora is a production-grade full-stack electronics repair service platform built with **React + TypeScript + Tailwind CSS** on the frontend and **Django + Django REST Framework + PostgreSQL + Celery + Redis** on the backend.

Its core differentiator is an **approval-first, auditable repair lifecycle**:
`Booking → Technician Assignment → Diagnosis → Itemized Quotation → Customer Approval → Repair → Quality Check → Payment & Invoice → Delivery`

---

## Architecture Overview

- **Frontend (`frontend/`)**: React 18, Vite, TypeScript (strict mode), Tailwind CSS, shadcn/ui-style primitives, React Router, TanStack Query, Axios (with automatic JWT refresh & concurrent request queuing), React Hook Form + Zod.
- **Backend (`backend/`)**: Python 3.12, Django 5.1, Django REST Framework, Simple JWT (refresh token rotation & blacklisting), `drf-spectacular` (OpenAPI/Swagger), Celery + Redis, Razorpay SDK (HMAC-SHA256 server-side verification).
- **Database & Storage**: PostgreSQL 16 (system of record), Redis 7 (Celery broker), local or AWS S3 private media storage with authorized file serving.
- **Interview Prep Guide**: See [docs/INTERVIEW_GUIDE.md](docs/INTERVIEW_GUIDE.md) for a guided walkthrough of every production engineering pattern in this codebase.

---

## Quick Start with Docker (Recommended)

```bash
docker compose up --build
```

Services started:
- **Frontend (Nginx + React)**: `http://localhost`
- **Backend API**: `http://localhost:8000/api/v1/`
- **Swagger / OpenAPI Docs**: `http://localhost:8000/api/v1/docs/`
- **PostgreSQL**: `localhost:5432`
- **Redis**: `localhost:6379`

---

## Local Development Setup (Without Docker)

### 1. Environment Variables
```bash
cp .env.example .env
```
If you do not have PostgreSQL running locally yet, set `USE_SQLITE=true` in `.env` for local development (strictly blocked in `config.settings.production`).

### 2. Backend Setup
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements/dev.txt
python manage.py migrate
python manage.py seed_fixora --with-demo-users
python manage.py runserver 8000
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Seeded Demo Accounts (`--with-demo-users`)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@fixora.local` | `FixoraAdmin@123` |
| Supervisor | `supervisor@fixora.local` | `FixoraSup@123` |
| Technician | `tech@fixora.local` | `FixoraTech@123` |
| Customer | `customer@fixora.local` | `FixoraCust@123` |

---

## Public Cloud Deployment (Render Backend + Vercel Frontend)

1. **Push to GitHub**: Initialize/set a GitHub remote and push this repository.
2. **Deploy Backend on Render** ([render.yaml](render.yaml)):
   - In Render Dashboard → **New +** → **Blueprint** → select your GitHub repo.
   - Render creates PostgreSQL (`fixora-db`) and Django API (`fixora-api`) automatically.
   - Set `CORS_ALLOWED_ORIGINS` and `FRONTEND_URL` to your Vercel URL once created.
3. **Deploy Frontend on Vercel** ([frontend/vercel.json](frontend/vercel.json)):
   - Import the repo in Vercel with **Root Directory** = `frontend`.
   - Add Environment Variable `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api/v1` (and optional `VITE_GOOGLE_CLIENT_ID`).
   - Deploy to get a public `https://<your-app>.vercel.app` URL.

---

## Running Tests & Quality Checks

### Backend
```bash
cd backend
.venv/bin/ruff check .
.venv/bin/pytest -v
```

### Frontend
```bash
cd frontend
npm run typecheck
npm run test
npm run build
```

---

## Key Environment Variables

See [`.env.example`](.env.example) for the complete list:
- `DJANGO_SETTINGS_MODULE`: `config.settings.development` or `config.settings.production`
- `DATABASE_URL`: PostgreSQL connection URI
- `REDIS_URL` / `CELERY_BROKER_URL`: Redis URI
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `PAYMENT_SANDBOX_MODE`: Payment gateway configuration
- `STORAGE_BACKEND`: `local` or `s3`
- `CORS_ALLOWED_ORIGINS`: Allowed frontend origins
