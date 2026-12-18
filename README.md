# StaySphere

A full-stack paying-guest (PG) accommodation management platform for property owners and their residents — rooms, rent collection, complaints, staff, announcements, and reporting in one place.

**Stack:** React 19 + Vite (frontend) · Node.js/Express + MongoDB/Mongoose (backend) · JWT auth with rotating refresh tokens · Cloudinary uploads · Sentry error monitoring

---

## Highlights

- **Role-based platform** — owners, residents and a platform admin, each with their own workspace.
- **Bed-level inventory** — per-bed rent/deposit, QR + short-code invites, prorated move-in rent, 30-day vacate notices.
- **Rent ledger** — auto-generated monthly rent (cron), partial payments, UPI/cash proof with owner approval, branded PDF receipts, overdue reminders.
- **Operations** — complaints with photos and staff assignment, visitors, tenant requests, inventory issue/return, utility charges, announcements, expenses, Excel/PDF reports, audit log.
- **Security** — JWT + rotating refresh tokens (hashed at rest), AES-256-GCM encrypted ID numbers, Helmet, rate limiting, NoSQL-operator sanitising, regex-escaped search, strict per-owner authorization on every resource, env validation at boot.
- **Quality** — Jest + Supertest suite on an in-memory replica set (transactions), ESLint clean, GitHub Actions CI.

## Changelog — review & hardening pass

### Security / correctness fixes
| Area | Problem | Fix |
|---|---|---|
| Auth | Deactivated users kept working with existing access/refresh tokens | `protect` / refresh now check `isActive`; admin deactivation revokes refresh tokens |
| Authorization | Any owner could allocate residents to, or delete, another owner's room; update another owner's complaints; read another PG's payments, staff, expenses, announcements | Ownership asserted on every `:pgId` / `:roomId` / `:id` route (`utils/ownership.js`) + regression tests |
| Injection | Express 5 makes `req.query` a getter, so the Mongo-operator sanitiser silently did nothing for query strings | Sanitiser rewritten to redefine `req.query` |
| Injection | User input was passed straight into `new RegExp()` (ReDoS / regex injection) in PG filters and global search | `escapeRegex` |
| Mass assignment | `createPG` / `createRoom` / `createStaff` / `createExpense` spread `req.body` | Explicit field whitelists |
| Reviews | Anyone (even owners) could review any PG | Only current/former residents of that PG |
| Data integrity | Vacating a resident not in the room still decremented occupancy; deleting a PG orphaned rooms/residents; duplicate room numbers | Validated; PG delete blocked while occupied and cascades rooms; unique room number per PG |
| Reports | Totals ignored partial payments and disagreed with the dashboard | Based on `amountPaid` everywhere |
| Ops | `uncaughtException` handler swallowed fatal errors; no env validation; seed script could run in production | Log + exit, graceful SIGTERM/SIGINT, `validateEnv()`, seed refuses in production |
| Perf | N+1 queries on PG listings and rent generation | Single aggregation / batched lookups |
| Frontend | Tailwind `dark:` classes followed the OS theme → unreadable half-dark auth pages | `darkMode: "class"` |
| Frontend | Admins were redirected to the resident dashboard; service worker cached error responses | Fixed |
| Frontend | 13 ESLint errors | 0 errors / 0 warnings |

### New features
- Overdue-rent detection: daily cron sends one reminder per overdue payment; owner dashboard shows an overdue banner with the outstanding amount.
- Saved/shortlisted PGs on the public listing (persisted in the browser).
- `/api/health` reports DB connection state.

### UI refresh
New landing page (stats, features, how-it-works, owner/resident panels, CTA), split-screen auth pages with accessible password fields, refined buttons/cards/tables/modals/empty states, Indian number formatting (₹1,24,500) everywhere, accessible confirm dialog (Esc, focus, ARIA).

---

## Project structure

```
staysphere/
├── backend/          Express API, MongoDB models, Cloudinary/Sentry config
│   ├── controllers/
│   ├── models/
│   ├── routes/
│   ├── middleware/
│   ├── utils/
│   ├── scripts/       one-off migration scripts
│   ├── tests/          Jest + Supertest, in-memory Mongo replica set
│   └── server.js
└── frontend/          React 19 + Vite, Tailwind CSS
    ├── src/
    │   ├── pages/       owner/, resident/, admin/, public pages
    │   ├── layouts/      OwnerLayout, ResidentLayout, AdminLayout
    │   ├── components/
    │   └── services/     one file per API resource (axios wrapper)
    └── vercel.json
```

---

## Getting started (local dev, Windows/PowerShell)

### Backend

```powershell
cd backend
npm install
copy .env.example .env    # edit the placeholders before starting
npm run seed               # optional: demo owner/resident/admin + sample data
npm run dev                 # nodemon, http://localhost:5000
```

### Frontend

```powershell
cd frontend
npm install
npm run dev                 # http://localhost:5173, proxies /api to VITE_API_URL or localhost:5000
```

### Tests

```powershell
cd backend
npm test
```

---

## Environment variables (backend/.env)

| Variable | Required | Notes |
|---|---|---|
| `MONGO_URI` | Yes | MongoDB connection string |
| `JWT_SECRET` | Yes | Signs short-lived (~1h) access tokens |
| `JWT_EXPIRE` | No | Default `1h` |
| `REFRESH_TOKEN_EXPIRE_DAYS` | No | Default `30`; refresh tokens are stored hashed with a TTL index |
| `ENCRYPTION_KEY` | Yes, before any ID proof is saved | 64-char hex string (32 bytes). **Never rotate this once data is encrypted** without running a re-encryption migration — back it up outside the repo. |
| `CLIENT_URLS` | Yes | Comma-separated list of allowed CORS origins |
| `FRONTEND_URL` | Yes | Used to build invite links |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Yes, for image uploads | |
| `SENTRY_DSN` | No | Sentry is a no-op if unset |
| `PORT` | No | Default `5000` |

`MONGO_URI`, `JWT_SECRET` and `ENCRYPTION_KEY` are validated at startup.

### Frontend (`frontend/.env`)

| Variable | Notes |
|---|---|
| `VITE_API_URL` | Backend origin, e.g. `http://localhost:5000`. Falls back to a relative `/api` if unset. |

---

## Core features

- **Owners:** multi-PG management, room and bed-level occupancy, rent generation, partial/offline payment records, QR/code resident invites, staff roster and attendance, expenses, utility-charge records, complaints, visitor approvals, tenant requests, shared inventory, announcements, activity log, PDF/Excel reports and analytics.
- **Residents:** join by QR/code, see outstanding rent balances, pay through direct UPI proof / cash claim, submit supporting document images for manual owner review, raise complaints, submit visitor registrations and property requests, view notices and submit vacate notices.
- **Operations API:** owner-scoped visitor, inventory, tenant-request and utility-charge endpoints. Inventory supports issue/return records; visitors support approval and gate check-in/check-out.
- **Security:** AES-256-GCM encryption at rest for ID proof numbers, short-lived JWT access tokens with rotating refresh tokens (revoked on password change), rate limiting, Helmet, Mongo-injection sanitization and owner/property ownership checks on new operations endpoints.
- **Admin:** read-only platform stats, owner/PG visibility, account suspension.

### EasyAavaas-inspired operations added in this update

StaySphere gives owners a responsive overview of monthly rent, occupancy and daily operations, plus a dedicated Properties view. The web app includes owner pages for Visitors, Tenant Requests, Inventory and Utility Charges, plus a resident Visitors & Requests page. The owner dashboard has a responsive portfolio view and quick links to these workflows. Existing room records now support an embedded bed list, and room allocation assigns the resident to the next available bed while keeping the older `residents` and `occupancy` fields for compatibility.

Rent records support partial balances through `amountPaid` and `partially_paid`. Owners can record an amount received against an outstanding rent record; resident and owner views show the remaining balance. Existing fully-paid records remain compatible.

Resident supporting documents are uploaded as images to Cloudinary and can be manually marked verified or rejected by the property's owner. This is a document review workflow only; it is not Aadhaar authentication, government verification or a background check.

### One-time database migration

Before using bed-level occupancy with an existing database, back up MongoDB and run:

```bash
cd backend
npm install
npm run migrate:room-beds
```

The migration creates bed entries for existing rooms and maps the room's current resident list onto occupied beds. New rooms create their bed entries automatically. The existing ID-proof encryption migration remains separate and should only be run according to its instructions.

### Mobile use

The frontend is a responsive React web application and an installable PWA shell. Open the deployed web URL on Android or iOS and use the browser's **Add to Home Screen** action. This is not a separate native Android/iOS application. API data still requires an internet connection.

### Integrations and workflow boundaries

- Rent is collected via direct UPI (with proof upload) or cash claims, both approved by the owner. There is no online payment gateway, Google sign-in or outgoing email, and therefore no self-service password reset.
- Utility charges are currently stored as separate property records; this update does not automatically split them into resident rent invoices.
- WhatsApp delivery/AI assistant and individual staff sign-in with per-person permissions require separate provider/account and authentication work; the current staff module remains the owner's staff roster and attendance tracker.
- Document upload currently accepts image files through the existing Cloudinary image uploader (JPG/PNG, up to 5 MB), not PDF files.

---

## Deployment

- **Frontend:** Vercel (`frontend/vercel.json` handles SPA rewrites).
- **Backend:** any Node host with a MongoDB connection; run the ID-proof encryption migration (`npm run migrate:encrypt-id-proofs`) once after first deploying `ENCRYPTION_KEY`.
- Remember: `ENCRYPTION_KEY` must never change after data is encrypted with it, and should be backed up somewhere outside the repo.#   s t a y s p h e r e  
 