# CivicPulse — Phase 3: Database Schema & API Contracts

**Owners:** Agent 7 (Backend Architect), Agent 9 (Database Engineer)  
**Status:** Complete  

---

## 1. Relational Database Entities

1. **`User`** — `id`, `name`, `email` (unique), `passwordHash`, `role` (`CITIZEN` | `STAFF` | `ADMIN`), `department`, `phone`, `isActive`, `createdAt`, `updatedAt`.
   - Indexes: `email` (unique), `role`, `isActive`.
2. **`Session`** — `id`, `tokenHash` (unique), `userId` (FK → User, cascade), `expiresAt`, `createdAt`.
   - Indexes: `tokenHash`, `userId`, `expiresAt`.
3. **`Report`** — `id`, `trackingCode` (unique, e.g. `CP-2026-0001`), `title`, `description`, `category` (`POTHOLE` | `STREETLIGHT` | `WATER_LEAK` | `SANITATION` | `TRAFFIC_SIGNAL` | `SIDEWALK` | `GRAFFITI` | `PARK_FACILITY` | `DRAINAGE` | `OTHER`), `severity` (`LOW` | `MEDIUM` | `HIGH` | `CRITICAL`), `status` (`SUBMITTED` | `TRIAGED` | `ASSIGNED` | `IN_PROGRESS` | `PENDING_VERIFICATION` | `RESOLVED` | `REJECTED`), `priorityScore` (0–100), `latitude`, `longitude`, `address`, `neighborhood`, `imageUrl`, `completionImageUrl`, `aiSuggestedCategory`, `aiConfidence`, `aiSeverityReason`, `aiEngine`, `duplicateOfId` (self-FK), `duplicateScore`, `upvotes`, `slaHours`, `dueAt`, `resolvedAt`, `reporterId` (FK → User), `assignedToId` (FK → User, nullable), `createdAt`, `updatedAt`.
   - Indexes: `status`, `category`, `severity`, `reporterId`, `assignedToId`, `(latitude, longitude)`, `createdAt`, `priorityScore`.
4. **`ReportUpdate`** — Timeline entries for each report: `id`, `reportId` (FK cascade), `authorId` (FK → User), `type` (`STATUS_CHANGE` | `NOTE` | `ASSIGNMENT` | `PHOTO_UPLOAD` | `VERIFICATION` | `AI_TRIAGE`), `fromStatus`, `toStatus`, `message`, `imageUrl`, `isInternal`, `createdAt`.
   - Indexes: `reportId`, `createdAt`.
5. **`Notification`** — `id`, `userId` (FK cascade), `reportId` (FK nullable), `title`, `body`, `type`, `isRead`, `createdAt`.
   - Indexes: `(userId, isRead)`, `createdAt`.
6. **`AuditLog`** — Security & governance trail: `id`, `actorId` (FK nullable), `action`, `entityType`, `entityId`, `details`, `createdAt`.
   - Indexes: `entityType`, `createdAt`, `actorId`.

### PostgreSQL Production Path
- Local development & verification runs on SQLite (`prisma/schema.prisma`, `DATABASE_URL="file:./dev.db"`).
- Production Docker/PostgreSQL uses `prisma/schema.postgresql.prisma` with identical models and indexes, switchable via `npm run db:generate:pg`.
- Backup strategy: Daily `pg_dump` cron in production (documented in `docs/OPERATIONS.md`); SQLite file snapshot helper for local dev.

---

## 2. REST API Contracts

### Auth
- `POST /api/auth/register` — Register citizen (`name`, `email`, `password`, `phone?`), creates hashed session cookie.
- `POST /api/auth/login` — Authenticate user (`email`, `password`), returns user profile & sets cookie.
- `POST /api/auth/logout` — Revokes session in DB & clears cookie.
- `GET /api/auth/me` — Returns current authenticated user (401 if unauthenticated).

### Reports
- `GET /api/reports` — Filtered, paginated list (`status`, `category`, `severity`, `search`, `assignedTo`, `mine`, `nearLat`, `nearLng`, `radiusKm`, `page`, `limit`, `sort`).
- `POST /api/reports` — Create report (auth required). Runs AI classification, duplicate check, severity/SLA scoring, creates initial timeline event, notifies admins.
- `GET /api/reports/[id]` — Full report detail with timeline, reporter/assignee summaries, possible duplicate target.
- `PATCH /api/reports/[id]` — Role-enforced updates:
  - Staff: status (`IN_PROGRESS`, `PENDING_VERIFICATION`) & `completionImageUrl` on assigned reports only.
  - Admin: assign staff, override category/severity/priority, verify & close (`RESOLVED` / `REJECTED`), triage.
- `POST /api/reports/[id]/notes` — Add public or internal field note.
- `POST /api/reports/[id]/upvote` — Authenticated citizen upvote for neighborhood impact prioritization.
- `DELETE /api/reports/[id]` — Admin-only deletion with audit log.

### AI Intelligence
- `POST /api/ai/analyze` — Real-time preview before submission: returns `suggestedCategory`, `confidence`, `severity`, `priorityScore`, `slaHours`, `reasons`, `engine`, and `potentialDuplicates[]`.

### Uploads
- `POST /api/uploads` — Authenticated `multipart/form-data` image upload (`file`), magic-byte verified (PNG/JPEG/WEBP/GIF, <= 5 MB), returns `{ url }`.

### Operations, Users & Notifications
- `GET /api/analytics` — Admin-only live KPIs, status/category/severity distributions, weekly trend, staff workload, and spatial hotspot clusters.
- `GET /api/users` — Admin-only list of users & staff with active task counts.
- `PATCH /api/users/[id]` — Admin-only role/department/active-status management (with audit log).
- `GET /api/notifications` — Authenticated user notifications + unread count.
- `PATCH /api/notifications` — Mark one or all notifications read.
- `GET /api/audit` — Admin-only recent audit log.

### Standards & Operations
- `GET /api/open311/v2/services` — Open311 GeoReport v2 service catalog.
- `GET /api/open311/v2/requests` — Open311 GeoReport v2 public request feed.
- `GET /api/health` — Readiness/liveness probe checking database connectivity.
