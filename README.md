# CivicPulse — AI-Powered Civic Infrastructure Platform

CivicPulse is a full-stack civic infrastructure reporting, triage, dispatch, and resolution verification platform connecting **Citizens**, **Maintenance Crews**, and **Operations Administrators**.

- **Production URL:** https://civicpulse-orcin.vercel.app
- **Repository:** https://github.com/MohamedWael11/CivicPulse

## Key Features

- **Citizen Portal (`/citizen`, `/report`, `/map`)**: Account registration, GPS + click-to-pin OpenStreetMap reporting, magic-byte-validated photo uploads, live AI category/severity/duplicate preview, personal report tracking, upvotes, and real-time notifications.
- **Multi-Agent RAG AI Assistant (`/ai-assistant`)**: 6-agent orchestration (Coordinator, Report Analysis, Knowledge Retrieval, Maintenance, Citizen Support, Analytics) with pgvector/cosine semantic search, grounded citations, conversation history, and role-based data isolation. See [MULTI-AGENT-RAG.md](MULTI-AGENT-RAG.md).
- **Maintenance Field Workspace (`/maintenance`)**: AI-priority-sorted work order queue, interactive assigned incident map, status transitions (`IN_PROGRESS` → `PENDING_VERIFICATION`), field notes, and completion photo proof upload.
- **Operations Command Center (`/admin`)**: Live KPIs, Recharts analytics (category bar chart, 7-day trend), spatial hotspot clustering overlay on OpenStreetMap, incident triage & staff dispatch, completion photo verification queue, user/staff RBAC management, and security audit logs.
- **Hybrid AI Intelligence Layer (`src/lib/ai.ts`)**: Uses `GEMINI_API_KEY` when configured; transparently falls back to a deterministic explainable engine (taxonomy classification, critical/high hazard scoring, SLA targets, Haversine + Jaccard duplicate detection, and Haversine centroid hotspot clustering).
- **Open311 GeoReport v2 Compatible**:
  - `GET /api/open311/v2/services`
  - `GET /api/open311/v2/requests`

## Architecture & Technology Stack

- **Frontend:** Next.js 14 App Router, TypeScript, Tailwind CSS, Leaflet (OpenStreetMap), Recharts, Lucide Icons
- **Backend:** Next.js API Route Handlers, Zod validation, server-side RBAC, `crypto.scryptSync` + SHA-256 `HttpOnly` DB sessions
- **Database:** Prisma ORM — SQLite (`prisma/schema.prisma`) for local development; PostgreSQL (`prisma/schema.postgresql.prisma`) via Supabase for production
- **Image Storage:** Vercel Blob (`@vercel/blob`) in production; magic-byte-validated local disk (`public/uploads/`) for local development

## Seeded Demo Accounts

| Role | Email | Default Local Password |
|---|---|---|
| **Admin** | `admin@civicpulse.org` | `AdminPass123!` |
| **Staff (Roads)** | `marcus@civicpulse.org` | `StaffPass123!` |
| **Staff (Lighting)** | `priya@civicpulse.org` | `StaffPass123!` |
| **Staff (Water)** | `david@civicpulse.org` | `StaffPass123!` |
| **Citizen** | `sarah@example.com` | `CitizenPass123!` |

> Override demo passwords in non-local environments using `SEED_ADMIN_PASSWORD`, `SEED_STAFF_PASSWORD`, and `SEED_CITIZEN_PASSWORD`.

## Local Development Quick Start

> On Windows PowerShell, if `npm.ps1` is blocked by execution policy, use `npm.cmd` and `npx.cmd`.

```bash
cp .env.example .env
npm install
npm run db:setup   # Generates Prisma client, pushes SQLite schema, seeds demo data
npm run dev        # Starts Next.js at http://localhost:3000
```

## Production Build & Tests

```bash
npm run typecheck  # TypeScript strict check
npm run test:unit  # Unit tests (auth crypto, Haversine, hotspots, Zod validation, env helpers)
npm run build      # Next.js production build
npm run test:e2e   # End-to-end API & RBAC test for Journeys A, B, C, D (server must be running)
```

## Vercel + Supabase + Vercel Blob Deployment

`vercel.json` runs `node scripts/vercel-build.mjs`, which automatically selects `prisma/schema.postgresql.prisma` when `DATABASE_URL` starts with `postgres://` or `postgresql://` (and avoids destructive schema resets during builds).

### 1. Environment Variables
Configure in Vercel Project Settings (see `.env.example`):
- `DATABASE_URL` — Supabase PostgreSQL pooled connection string
- `DIRECT_URL` — Optional direct PostgreSQL URL for migrations
- `BLOB_READ_WRITE_TOKEN` — Auto-injected when Vercel Blob store (`civicpulse-uploads`) is connected
- `COOKIE_SECURE` — `true`
- `SESSION_TTL_DAYS` — `7`
- `UPLOAD_MAX_BYTES` — `5242880`
- `NEXT_PUBLIC_APP_URL` — `https://civicpulse-orcin.vercel.app`
- `GEMINI_API_KEY` — Optional (falls back to `local-heuristic` if omitted)

### 2. Controlled Schema Sync & Idempotent Seeding (Run Once)
```bash
DATABASE_URL="postgresql://..." npx prisma db push --schema=prisma/schema.postgresql.prisma
DATABASE_URL="postgresql://..." npx tsx prisma/seed.ts
```

### 3. Verify Health Endpoint
`GET /api/health` reports `dbProvider`, `persistentDatabase`, `storage`, and `aiEngine` without exposing secrets.

## Docker / Self-Hosted PostgreSQL Deployment

```bash
docker compose up --build -d
```

## Project Documentation & Handovers

- [docs/PRODUCTION-DEPLOYMENT.md](docs/PRODUCTION-DEPLOYMENT.md) — Vercel + Supabase + Blob checklist
- [docs/HANDOVER.md](docs/HANDOVER.md) — Living phase-by-phase handover document
- [docs/TASK-BOARD.md](docs/TASK-BOARD.md) — 15-agent roster & phase board
- [docs/PHASE-01-RESEARCH.md](docs/PHASE-01-RESEARCH.md) — Grounded market research & env audit
- [docs/PHASE-02-PRD-ARCHITECTURE.md](docs/PHASE-02-PRD-ARCHITECTURE.md) — PRD, ADRs, RBAC matrix
- [docs/PHASE-03-DB-API.md](docs/PHASE-03-DB-API.md) — Database schema & API contracts
