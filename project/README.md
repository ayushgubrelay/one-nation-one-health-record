# One Nation One Health Record – ABHA Integrated Platform

A unified, consent-driven digital healthcare platform built on the **Ayushman Bharat Digital Mission (ABDM)** workflow, **HL7 FHIR R4** standards, and **Role-Based Access Control (RBAC)** connecting Patients, Doctors, Pharmacies, Laboratories, and Administrators.

---

## Architecture

```
Frontend (React.js 18 + Tailwind CSS)
  ├── Patient Portal     (ABHA Login, Medical History, Rx, Lab Reports, Appointments, Consent)
  ├── Doctor Portal      (ABHA Patient Search, Consent Requests, Diagnosis + e-Rx, FHIR Viewer)
  ├── Pharmacy Portal    (Rx Verification, Medicine Dispensing, Batch Inventory & Expiry Alerts)
  ├── Laboratory Portal  (Test Requisitions, Structured Results Entry, Linked FHIR Reports)
  └── Admin Portal       (User KYC, HFR Institutions, Audit Logs + CSV Export, Analytics, Settings)
          │
          ▼  HTTPS / JWT + RBAC / Rate Limiting
Backend REST API (Node.js + Express.js)
  ├── Authentication     (JWT + Demo OTP + ABHA ID Login)
  ├── Consent Manager    (Time-bound, granular HI-type consent artifacts + Access Logs)
  ├── ABDM Bridge        (Session, ABHA Create/Verify/Search, HPR, HFR/HIP, HIU, Encrypted Transfer)
  ├── FHIR R4 Engine     (Patient, Condition, MedicationRequest, DiagnosticReport, DocumentReference, Bundle)
  └── Security Layer     (Helmet, CORS, bcryptjs, AES-256-GCM Payload Encryption, Audit Trails)
          │
          ▼
MongoDB Database (Mongoose ODM)
```

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, React Router v6, Tailwind CSS 3, Chart.js / react-chartjs-2, Axios, React Icons, React Toastify |
| **Backend** | Node.js, Express.js, Mongoose, JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `express-rate-limit`, `multer`, `express-validator` |
| **Database** | MongoDB |
| **Standards & APIs** | ABDM Sandbox APIs (HIP / HIU / HPR / HFR), HL7 FHIR R4 (NRCeS India Profiles) |
| **Security** | Optional Native HTTPS (TLS), AES-256-GCM Payload Encryption, RBAC, Immutable Audit Logging |

---

## ABDM Workflow Implementation & Simulation Notice

1. **Application Registration (ABDM Sandbox vs Mock Simulation)**: Configured via `ABDM_BASE_URL`, `ABDM_CLIENT_ID`, `ABDM_CLIENT_SECRET`, and `ABDM_DEMO_MODE` in `backend/.env`. When `ABDM_DEMO_MODE=true` or sandbox credentials are unset, endpoints return explicitly flagged `mode: "mock-simulation"` (`isSimulated: true`) responses instead of calling live NHA servers; when `ABDM_DEMO_MODE=false` with valid credentials, live HTTP calls to `ABDM_BASE_URL` fail explicitly (`502`) rather than silently faking success. Check active mode via `GET /api/abdm/status`.
2. **ABHA Identity & Mobile OTP Verification**: `POST /api/abdm/abha/create`, `POST /api/abdm/abha/verify`, `POST /api/abdm/abha/search`, `POST /api/auth/verify-registration-otp`, `POST /api/auth/resend-registration-otp`, and `POST /api/auth/abha/send-otp` + `/api/auth/abha/verify-otp`. Configure real phone SMS delivery via `TWILIO_*`, `FAST2SMS_API_KEY`, `MSG91_*`, or `SMS_WEBHOOK_URL` in `backend/.env`; keep `ALLOW_DEMO_OTP=false` so OTPs are never exposed to browser clients.
3. **Facility & Professional Registration**: HFR/HIP registration (`POST /api/abdm/hip/register`, `POST /api/abdm/hfr/register` – Admin gated) and Healthcare Professionals Registry (`POST /api/abdm/hpr/register`).
4. **Health Information User (HIU)**: Verified Doctors/institutions request granular patient consent (`POST /api/abdm/hiu/consent/request`, `POST /api/abdm/hiu/consent/status`).
5. **Health Information Provider (HIP) & Consent-Based Exchange**: Patients grant/deny/revoke consents (`PATCH /api/consents/:id/grant|deny|revoke`); consented records are packaged into **HL7 FHIR R4 Bundles** (`GET /api/abdm/fhir/:recordId`) and transferred with **AES-256-GCM** encryption (`POST /api/abdm/hip/health-info/transfer`).

---

## Security Architecture & Audit Hardening

- **No Hardcoded Secrets**: `JWT_SECRET` and `DATA_ENCRYPTION_KEY` must be configured via environment variables (`backend/config/security.js`); missing keys prevent production startup.
- **Role & Verification Enforcement**: All 5 roles (`patient`, `doctor`, `pharmacy`, `laboratory`, `admin`) are enforced on backend routes; Doctors, Pharmacies, and Laboratories require `isVerified: true` (`requireVerifiedProvider`) before accessing clinical/operational endpoints.
- **Consent & Tenant Isolation**:
  - Doctors require active non-expired `granted` patient consent to read full histories or FHIR bundles, and active consent or non-cancelled appointment for clinical writes.
  - Pharmacies are strictly restricted to prescriptions authorized via patient consent or explicit pharmacy authorization (`403` on clinical records/FHIR/documents).
  - Laboratories cannot access or modify test orders assigned to other laboratories or external lab institutions (`403`).
- **Private Medical Document Access (`/api/documents/:filename`)**: Public `/uploads` static serving has been removed; file downloads require JWT authentication, ownership/consent verification, path-traversal protection, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and `AuditLog` tracking.
- **Input & Query Safety**: Strong password complexity enforcement (8+ chars, uppercase, lowercase, digit, special character), registration OTP verification (`POST /api/auth/verify-registration-otp`, `POST /api/auth/resend-registration-otp`) with SHA-256 OTP hashing & 5-attempt lockout, recursive NoSQL operator (`$...`) and prototype-pollution key stripping (`sanitizeRequest`), strict MongoDB ObjectId route validation (`validateObjectIdParam`), `bcryptjs` password hashing, and auth rate limiting.
- **Known Scope / Remaining Considerations**: Live NHA ABDM Sandbox/Production connectivity requires valid sandbox credentials and whitelisted callback URLs (`ABDM_DEMO_MODE=false`); TLS termination should use trusted certificates or a TLS-terminating reverse proxy in deployment.

---

## Deployment (Vercel + Render + MongoDB Atlas)

This deployment configuration is intended for a **demo with synthetic data only**. Uploaded files are stored on the backend's local filesystem and are not durable on Render's free service. Do not store real patient information until persistent private file storage and a production security/compliance review are in place.

1. Create a MongoDB Atlas database and database user. Copy the application connection string; replace its password placeholder and include the database name `abha_health_platform`. Configure Atlas network access for the Render service.
2. In Render, create a Blueprint from this repository using [`render.yaml`](../render.yaml). The API service uses `project/backend` as its root. Set `MONGODB_URI` to the Atlas connection string. Render generates `JWT_SECRET` and `DATA_ENCRYPTION_KEY`.
3. In Vercel, import the repository and set the project root directory to `project/frontend`. The included [`vercel.json`](./frontend/vercel.json) configures the React build and client-side routes.
4. Add the Vercel production URL to the Render API's `CORS_ORIGIN` environment variable (for example, `https://your-app.vercel.app`). Set Vercel's `REACT_APP_API_URL` environment variable to `https://<your-render-service>.onrender.com/api`, then redeploy the frontend.
5. Verify the API at `https://<your-render-service>.onrender.com/api/health`, then test the frontend login and API connection.

Keep Atlas credentials and provider secrets in provider environment settings only; do not commit them or put them in the frontend. The Render free service may sleep when idle, so the first API request can take longer.

Registration OTP delivery requires a configured SMS provider. Demo OTP exposure remains disabled in production.

## Setup & Running Locally

### Prerequisites
- Node.js 18+
- MongoDB running on `mongodb://localhost:27017` (or MongoDB Atlas URI)

### 1. Backend Setup
```bash
cd backend
cp .env.example .env   # (already pre-configured in .env for local dev)
npm install
npm run seed           # Seeds demo institutions, 5 stakeholder accounts, FHIR records, consents & inventory
npm run dev            # Starts API server on http://localhost:5001
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm start              # Starts React app on http://localhost:3000
```

### 3. Production Build & Automated E2E Tests
```bash
# Run full-stack API & workflow integration tests (requires MongoDB running)
cd backend && npm test

# Build optimized React production bundle
cd frontend && npm run build
```

### 4. Enabling HTTPS (Optional TLS Mode)
Set the following in `backend/.env`:
```env
HTTPS_ENABLED=true
SSL_KEY_PATH=/path/to/privkey.pem
SSL_CERT_PATH=/path/to/fullchain.pem
```

---

## Seeded Demo Credentials

| Role | Email | Password | Additional Notes |
| --- | --- | --- | --- |
| **Patient** | `patient@demo.com` | `Patient@123` | ABHA ID: `12-3456-7890-1234` (OTP via `ALLOW_DEMO_OTP=true` dev mode) |
| **Doctor** | `doctor@demo.com` | `Doctor@123` | Internal Medicine & Diabetology (`Dr. Vikram Mehta`) |
| **Doctor 2** | `dr.meera@demo.com` | `Doctor@123` | Cardiology (`Dr. Meera Nair`) – Pending consent workflow demo |
| **Pharmacy** | `pharmacy@demo.com` | `Pharmacy@123` | Jan Aushadhi Digital Pharmacy |
| **Laboratory** | `lab@demo.com` | `Lab@1234` | Metro Reference Diagnostic Laboratory |
| **Admin** | `admin@abha.gov.in` | `Admin@123` | Full governance, verification, audit & analytics access |

> You can also preview every dashboard without a backend connection using **Quick Demo Preview (Offline Mode)** on `/login`.

### Creating a production administrator

Admin self-registration is disabled. To create an admin in a live database, deploy the backend with the `bootstrap:admin` script, then run it once from a trusted interactive terminal with the backend's production `MONGODB_URI` configured:

```bash
cd project/backend
npm run bootstrap:admin -- <admin-email>
```

The script prompts for and hides a password, enforces the platform password policy, and refuses to overwrite an existing account. Use a unique password of at least 8 characters with uppercase, lowercase, a number, and a special character. Do not use the demo seed command on a live database; it clears existing collections.

---

## Key API Endpoints

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/abha/send-otp`, `POST /api/auth/abha/verify-otp`, `GET /api/auth/me`, `PUT /api/auth/profile`
- **Patient**: `GET /api/patients/overview`, `/medical-history`, `/prescriptions`, `/lab-reports`, `/appointments`, `/access-logs`, `/records/:id/download`
- **Doctor**: `GET /api/doctors/overview`, `/patients/search`, `/patients/authorized`, `/patients/:patientId/records`, `POST /api/doctors/diagnosis`, `/request-consent`, `/upload-document`
- **Pharmacy**: `GET /api/pharmacy/overview`, `/prescriptions`, `/inventory`, `/inventory/low-stock`, `PATCH /api/pharmacy/prescriptions/:id/verify`, `POST /api/pharmacy/prescriptions/:id/dispense`
- **Laboratory**: `GET /api/laboratory/overview`, `/test-requests`, `/reports`, `PATCH /api/laboratory/test-requests/:id/status`, `POST /api/laboratory/test-requests/:id/results`
- **Admin**: `GET /api/admin/overview`, `/users`, `/institutions`, `/audit-logs`, `/audit-logs/export`, `/analytics`, `/settings`, `PATCH /api/admin/users/:id/verify`, `PATCH /api/admin/institutions/:id/verify`
- **Consent & Appointments**: `/api/consents/*`, `/api/appointments/*`
- **Documents**: `GET /api/documents/:filename` (JWT + role/consent gated, zero public `/uploads` exposure)
- **ABDM & FHIR**: `GET /api/abdm/status`, `/api/abdm/session`, `/abha/create`, `/abha/verify`, `/abha/search`, `/hip/register`, `/hpr/register`, `/hiu/consent/request`, `/hip/health-info/transfer`, `GET /api/abdm/fhir/:recordId`
