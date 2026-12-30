# CivicPulse — AI-Powered Civic Infrastructure Platform

CivicPulse is a full-stack civic infrastructure reporting, triage, dispatch, and resolution verification platform connecting **Citizens**, **Maintenance Crews**, and **Operations Administrators**.

## Key Features

- **Citizen Portal (`/citizen`, `/report`, `/map`)**: Account registration, GPS + click-to-pin OpenStreetMap reporting, magic-byte-validated photo uploads, live AI category/severity/duplicate preview, personal report tracking, upvotes, and real-time notifications.
- **Maintenance Field Workspace (`/maintenance`)**: AI-priority-sorted work order queue, interactive assigned incident map, status transitions (`IN_PROGRESS` → `PENDING_VERIFICATION`), field notes, and completion photo proof upload.
- **Operations Command Center (`/admin`)**: Live KPIs, Recharts analytics (category bar chart, 7-day trend), spatial hotspot clustering overlay on OpenStreetMap, incident triage & staff dispatch, completion photo verification queue, user/staff RBAC management, and security audit logs.
- **Hybrid AI Intelligence Layer (`src/lib/ai.ts`)**: Uses `GEMINI_API_KEY` when configured; transparently falls back to a deterministic explainable engine (taxonomy classification, critical/high hazard scoring, SLA targets, Haversine + Jaccard duplicate detection, and grid hotspot clustering).
- **Open311 GeoReport v2 Compatible**:
  - `GET /api/open311/v2/services`
  - `GET /api/open311/v2/requests`

## Seeded Local Demo Accounts

| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@civicpulse.org` | `AdminPass123!` |
| **Staff (Roads)** | `marcus@civicpulse.org` | `StaffPass123!` |
| **Staff (Lighting)** | `priya@civicpulse.org` | `StaffPass123!` |
| **Staff (Water)** | `david@civicpulse.org` | `StaffPass123!` |
| **Citizen** | `sarah@example.com` | `CitizenPass123!` |

## Local Development Quick Start

> On Windows PowerShell, if `npm.ps1` is blocked by execution policy, use `npm.cmd` and `npx.cmd`.

```bash
npm install
npm run db:setup   # Generates Prisma client, pushes SQLite schema, seeds demo data
npm run dev        # Starts Next.js at http://localhost:3000
```

## Production Build & Tests

```bash
npm run typecheck  # TypeScript strict check
npm run test:unit  # Unit tests (auth crypto, Haversine, hotspots, Zod validation)
npm run build      # Standalone production build
npm run test:e2e   # End-to-end API & RBAC test for Journeys A, B, C, D (server must be running)
```

## Docker / PostgreSQL Deployment

```bash
docker compose up --build -d
```

See `.env.example`, `prisma/schema.postgresql.prisma`, `Dockerfile`, and `docker-compose.yml` for production configuration.

## Project Documentation & Handovers

- [docs/HANDOVER.md](docs/HANDOVER.md) — Living phase-by-phase handover document
- [docs/TASK-BOARD.md](docs/TASK-BOARD.md) — 15-agent roster & phase board
- [docs/PHASE-01-RESEARCH.md](docs/PHASE-01-RESEARCH.md) — Grounded market research & env audit
- [docs/PHASE-02-PRD-ARCHITECTURE.md](docs/PHASE-02-PRD-ARCHITECTURE.md) — PRD, ADRs, RBAC matrix
- [docs/PHASE-03-DB-API.md](docs/PHASE-03-DB-API.md) — Database schema & API contracts
