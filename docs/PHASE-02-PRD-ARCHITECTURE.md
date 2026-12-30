# CivicPulse — Phase 2: Product Requirements & Technical Architecture

**Owners:** Agent 1 (CTO), Agent 2 (Product Manager), Agent 7 (Backend Architect)  
**Status:** Complete  

---

## 1. Product Vision & Users

CivicPulse is a real-world, AI-powered civic infrastructure reporting and operations platform connecting three roles:

1. **Citizen (`CITIZEN`)** — Discovers and reports infrastructure defects (potholes, streetlights, water leaks, sanitation, sidewalks, traffic signals, parks, graffiti), uploads photos, pins GPS location on an interactive OpenStreetMap map, views nearby reports, receives live status notifications, and tracks ticket progress through verified photo resolution.
2. **Maintenance Staff (`STAFF`)** — Receives prioritized work orders assigned by Operations Admins, views task details and field map, updates workflow status (`ASSIGNED` → `IN_PROGRESS` → `PENDING_VERIFICATION`), logs field notes, and uploads **completion verification photos**.
3. **Operations Administrator (`ADMIN`)** — Monitors all incidents across the city via KPI dashboard, interactive map, hotspot clustering, and SLA analytics; filters and triages incidents; reviews AI-flagged duplicates and severity recommendations; assigns tasks to staff; manages staff capacity & user roles; verifies completion photos before closing tickets; views audit logs.

---

## 2. Core User Journeys (Acceptance Criteria)

- **Journey A (Citizen):** Register → Auto-login → Navigate to `/report` → Upload photo + pin location + enter title/description → Live AI preview suggests category, severity, urgency score, and checks duplicates → Submit report → Confirmation with tracking ID → Track status & notifications on `/citizen` and `/reports/[id]`.
- **Journey B (Admin Triage):** Login as Admin → Open `/admin` → View new incident on table & map → Review AI classification, duplicate alert, and priority score → Assign to Maintenance Staff member → Status moves to `ASSIGNED` → Citizen & Staff receive notifications.
- **Journey C (Field Execution):** Login as Maintenance Staff → Open `/maintenance` → Inspect assigned task on list & map → Start work (`IN_PROGRESS`) + add field note → Upload completion photo + submit (`PENDING_VERIFICATION`) → Admin receives notification.
- **Journey D (Verification & Analytics):** Login as Admin → Open incident in `PENDING_VERIFICATION` → Inspect before/after photos side by side → Approve & close (`RESOLVED`) → Citizen notified → Analytics dashboard KPIs, resolution rate, category chart, and hotspot clusters immediately update.

---

## 3. Architecture Decision Records (ADRs)

| ADR | Decision | Technical Rationale |
|---|---|---|
| **ADR-001** | **Next.js 15 App Router + TypeScript** | Single coherent full-stack codebase combining SSR/CSR pages, REST API route handlers, server-side RBAC, and Docker standalone output. |
| **ADR-002** | **Tailwind CSS v3 + Custom Accessible Design System** | Crisp, premium civic-SaaS design tokens (Slate/Indigo/Emerald/Amber/Rose), WCAG AA contrast, zero heavy runtime CSS overhead. |
| **ADR-003** | **Prisma ORM: SQLite (`dev.db`) locally + PostgreSQL schema for production** | Local machine has no `psql` or Docker. SQLite gives 100% real relational persistence, indexes, foreign keys, and verifiable E2E tests today; `prisma/schema.postgresql.prisma` + `docker-compose.yml` switch cleanly to PostgreSQL in container/prod deployment. |
| **ADR-004** | **Signed HttpOnly Session Cookie Auth + `scrypt` Password Hashing** | Uses Node.js built-in `crypto.scryptSync` (salted, timing-safe verification) + database-backed `Session` table with opaque CSPRNG tokens stored hashed (`SHA-256`) in DB and sent via `HttpOnly; SameSite=Lax; Path=/` cookie. Zero JWT secret leakage risk, instant server-side revocation. |
| **ADR-005** | **OpenStreetMap + Leaflet (client-only dynamic import)** | Free, open civic mapping with zero API key requirement. Custom SVG status markers, interactive click-to-pin coordinate picker, browser geolocation support, and hotspot circles. |
| **ADR-006** | **Local Secure File Storage Abstraction (`public/uploads` validated via magic bytes)** | Validates MIME type, file signature (JPEG/PNG/WEBP/GIF), and size limit (<= 5 MB), renames to random UUID, blocks path traversal. Clean storage interface (`src/lib/storage.ts`) ready to swap to S3/GCS via env var. |
| **ADR-007** | **Hybrid AI Intelligence Engine (`src/lib/ai.ts`)** | Calls Gemini Vision/Text API if `GEMINI_API_KEY` is configured; otherwise transparently uses a deterministic, explainable multi-signal engine (weighted keyword + phrase taxonomy, image metadata hints, Haversine distance + Jaccard token similarity duplicate detector, SLA urgency formula, and grid-based spatial hotspot clustering). Response always declares `engine: "gemini" | "local-heuristic"`. |
| **ADR-008** | **Open311 GeoReport v2 Compatibility** | Exposes `/api/open311/v2/services` and `/api/open311/v2/requests` alongside native REST APIs for standards-based municipal interoperability. |
| **ADR-009** | **Recharts for Analytics** | Composable, responsive SVG charts for category distribution, status pipeline, severity breakdown, and weekly resolution trends. |

---

## 4. Role-Based Access Control (RBAC) Matrix

| Action | Public | Citizen | Staff | Admin |
|---|---|---|---|---|
| View landing page & public issue map | Yes | Yes | Yes | Yes |
| View Open311 public services/requests | Yes | Yes | Yes | Yes |
| Register citizen account | Yes | — | — | — |
| Create new report & upload photo | No | Yes | Yes | Yes |
| View own reports & nearby public reports | Partial | Yes | Yes | Yes |
| View assigned tasks & update status (`IN_PROGRESS`, `PENDING_VERIFICATION`) | No | No | Yes (assigned only) | Yes |
| Upload completion verification photo | No | No | Yes (assigned only) | Yes |
| Assign/reassign staff & change priority | No | No | No | Yes |
| Verify completion & close (`RESOLVED` / `REJECTED`) | No | No | No | Yes |
| Manage staff/users & view audit logs | No | No | No | Yes |
| View Operations Analytics dashboard | No | No | No | Yes |
