# Resume material — StaySphere

**StaySphere — PG / Hostel Management Platform** · React 19, Vite, Tailwind, Node.js, Express 5, MongoDB (Mongoose), Cloudinary, Jest

- Built a multi-role (owner / resident / admin) SaaS for paying-guest accommodation covering bed-level occupancy, QR-code resident onboarding, rent ledger, complaints, visitors, inventory, expenses and reporting (PDF/Excel).
- Implemented payments with UPI/cash proof-and-approve flows, partial payments, prorated move-in rent, cron-generated monthly rent and overdue reminders.
- Designed security: JWT with rotating, hashed refresh tokens, AES-256-GCM encryption of ID numbers, rate limiting, NoSQL-injection sanitising, strict per-tenant authorization with regression tests.
- Used MongoDB multi-document transactions for allocation / invite-claim flows so room occupancy, resident assignment and charges commit atomically.
- Audited the codebase and fixed 15+ defects (cross-tenant IDOR, ReDoS) and shipped a UI redesign with CI (lint, build, Jest + Supertest).

**Interview talking points:** why transactions for allocation; refresh-token rotation and reuse detection; why Express 5 broke `req.query` sanitising; per-owner authorization as a cross-cutting concern.
