# CivicPulse — AI-Powered Civic Infrastructure & Multi-Agent RAG Platform

[![Next.js](https://img.shields.io/badge/Next.js-14_App_Router-black?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![Prisma](https://img.shields.io/badge/Prisma-5.22-2D3748?logo=prisma)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/Supabase-PostgreSQL_%2B_pgvector-3ECF8E?logo=supabase)](https://supabase.com/)
[![Deployed on Vercel](https://img.shields.io/badge/Vercel-Production_Ready-000000?logo=vercel)](https://civicpulse-orcin.vercel.app)

- **Live Production Application:** https://civicpulse-orcin.vercel.app
- **GitHub Repository:** https://github.com/MohamedWael11/CivicPulse

---

## 1. Project Title and Overview

**CivicPulse** is a production-grade, AI-powered civic infrastructure reporting, triage, dispatch, and resolution verification platform. It connects **Citizens**, **Maintenance Crews**, and **City Operations Administrators** in a closed-loop workflow backed by **Supabase PostgreSQL + `pgvector`**, **Vercel Blob**, **Email OTP verification**, **Open311 GeoReport v2 compatibility**, and a **6-Agent RAG Assistant**.

## 2. Project Description

Municipalities often suffer from fragmented 311 channels, duplicate pothole/leak submissions, opaque prioritization, and the "notification black hole" where citizens never know whether an issue was fixed. CivicPulse unifies reporting, automated AI triage, spatial duplicate detection, field crew execution with mandatory after-repair photographic proof, and an intelligent Multi-Agent RAG assistant into one modern SaaS web application with full Light and Dark Mode support.

## 3. Problem Statement

- Citizens lack transparent, real-time visibility into reported street, lighting, drainage, and sanitation defects.
- Municipal triage teams are overwhelmed by duplicate reports and manual priority sorting.
- Field repairs often lack verifiable before-and-after photographic evidence before tickets are closed.
- Operations leaders need live geographic hotspot clustering and SLA analytics rather than static spreadsheets.

## 4. Objectives

1. Deliver a responsive, accessible, Light/Dark-themed web platform for Citizens, Maintenance Staff, and Operations Admins.
2. Secure authentication with salted `scrypt` passwords, **6-digit Email OTP verification**, and `HttpOnly` database-backed sessions.
3. Automate report categorization, severity/SLA scoring, duplicate detection, and hotspot clustering.
4. Provide a genuine **6-Agent RAG Assistant** grounded in live database records and vector-retrieved municipal SOPs.
5. Maintain open-standards interoperability via **Open311 GeoReport v2** endpoints.

## 5. Key Features

- **Citizen Portal (`/citizen`, `/report`, `/map`):** Registration & login with Email OTP, interactive OpenStreetMap pin-drop & GPS, magic-byte-validated photo uploads (Vercel Blob), live AI triage & duplicate preview, personal report tracking, impact upvotes, and live notifications.
- **Maintenance Field Workspace (`/maintenance`):** AI-priority-sorted work order queue, assigned task map, status transitions (`ASSIGNED` → `IN_PROGRESS` → `PENDING_VERIFICATION`), internal/public field notes, and **After-Repair proof photo upload**.
- **Operations Command Center (`/admin`):** Real-time KPIs, Recharts category & 7-day trend visualizations, spatial hotspot overlay map, staff dispatch dropdowns, **Before/After photo verification queue** (with Approve & Request Rework), RBAC user management, and immutable `AuditLog` viewer.
- **Multi-Agent RAG AI Assistant (`/ai-assistant`):** 6 specialized agents collaborating in parallel with role-enforced data isolation, source citations, conversation history, and Admin knowledge base ingestion.
- **Global UX & Theme System:** Persistent Light/Dark/System theme toggle with flash-prevention, route-level navigation progress bar, branded skeleton loaders, and `max-w-[1440px]` desktop layouts.

## 6. User Roles and Permissions

| Capability | Public | Citizen (`CITIZEN`) | Maintenance (`STAFF`) | Admin (`ADMIN`) |
|---|---|---|---|---|
| View landing page, live map, Open311 v2 APIs | Yes | Yes | Yes | Yes |
| Register & verify via Email OTP | Yes | — | — | — |
| Create reports & upload Before-Repair photos | No | Yes | Yes | Yes |
| View & track own reports / AI Assistant (`PUBLIC` docs) | No | Yes | Yes | Yes |
| Update assigned tasks (`IN_PROGRESS`, `PENDING_VERIFICATION`) & upload After-Repair photos | No | No | Assigned only | Yes |
| Assign/reassign staff, verify photos, close (`RESOLVED`) or request rework | No | No | No | Yes |
| View citywide analytics, hotspots, user RBAC, audit logs, & ingest knowledge docs | No | No | No | Yes |

## 7. System Architecture

```mermaid
flowchart LR
    Client["Next.js 14 App Router UI (Light/Dark + Leaflet + Recharts)"] -->|"HTTPS / REST + Open311"| API["Next.js API Route Handlers (Zod + RBAC + Rate Limit)"]
    API --> Auth["Auth & Email OTP (scrypt + SHA-256 Sessions + Resend)"]
    API --> Storage["Vercel Blob Storage (Magic-Byte Validated Images)"]
    API --> AI["Hybrid AI Triage + 6-Agent RAG Orchestrator"]
    AI -->|"LLM Synthesis"| Gemini["Google Gemini (gemini-flash-latest)"]
    API --> DB[("Supabase PostgreSQL + pgvector (HNSW)")]
```

## 8. Technology Stack

- **Frontend:** Next.js 14 (App Router), React 18, TypeScript 5.7, Tailwind CSS 3.4, Lucide Icons, Leaflet (OpenStreetMap), Recharts
- **Backend:** Next.js Route Handlers, Zod validation, Node.js `crypto` (`scryptSync`, `timingSafeEqual`, `randomInt`, `sha256`)
- **Database & Vector Store:** Prisma ORM 5.22, Supabase PostgreSQL + `pgvector` (production), SQLite (zero-dependency local dev)
- **Cloud Storage & Email:** `@vercel/blob` (persistent image storage), Resend REST API (OTP email delivery)
- **AI / LLM:** Google Gemini (`gemini-flash-latest`) with transparent deterministic local fallbacks (`local-heuristic`, `local-ngram-768`, `extractive-grounded-fallback`)

## 9. Multi-Agent RAG Architecture

```mermaid
flowchart TD
    U["User (/ai-assistant)"] -->|"POST /api/ai/chat"| API["Auth + Zod + 25/min Rate Limit"]
    API --> C["CoordinatorAgent (src/lib/agents/coordinator.ts)"]
    C -->|"classifyIntent()"| SEL{"Parallel Agent Selection (8s timeout)"}
    SEL --> K["KnowledgeRetrievalAgent"]
    SEL --> RA["ReportAnalysisAgent"]
    SEL --> M["MaintenanceAgent"]
    SEL --> CS["CitizenSupportAgent"]
    SEL --> AN["AnalyticsAgent"]
    K --> VS["vector-store.ts (pgvector / Prisma cosine)"]
    M --> VS
    VS --> DB[("Supabase PostgreSQL + pgvector")]
    RA & CS & AN --> DB
    K & RA & M & CS & AN --> C
    C -->|"Untrusted-Data Guard"| LLM["Gemini / Extractive Fallback"]
    LLM -->|"Answer + Citations + Traces"| U
```

## 10. AI Agents and Their Responsibilities

1. **CoordinatorAgent** (`src/lib/agents/coordinator.ts`): Classifies query intent (`STATUS_INQUIRY`, `MAINTENANCE_GUIDANCE`, `REPORT_ANALYSIS`, `ANALYTICS_TRENDS`, `GENERAL_KNOWLEDGE`), selects only needed specialists, executes them in parallel with an 8-second timeout wrapper, deduplicates sources, synthesizes the grounded response, and persists `AIConversation`, `AIMessage`, and `AgentExecutionLog`.
2. **KnowledgeRetrievalAgent** (`src/lib/agents/specialists.ts`): Performs semantic vector search over chunked municipal guidelines filtered by the caller's role visibility (`PUBLIC`, `STAFF_ONLY`, `ADMIN_ONLY`).
3. **CitizenSupportAgent** (`src/lib/agents/specialists.ts`): Answers report status and tracking inquiries (`CP-YYYY-XXXX`), strictly enforcing `reporterId === userId` for citizens and `assignedToId === userId` for staff.
4. **ReportAnalysisAgent** (`src/lib/agents/specialists.ts`): Explains AI severity/priority rationale and runs `findPotentialDuplicates()` across authorized reports.
5. **MaintenanceAgent** (`src/lib/agents/specialists.ts`): Retrieves category-aware repair SOPs and safety procedures without fabricating repair completion.
6. **AnalyticsAgent** (`src/lib/agents/specialists.ts`): Computes live database metrics and Haversine centroid hotspots (`ADMIN` sees citywide data; `STAFF` sees assigned workload; `CITIZEN` is denied admin analytics).

## 11. RAG Pipeline

1. **Ingestion (`ingestKnowledgeDocument`):** Sanitizes untrusted text (`sanitizeUntrustedContext`), computes SHA-256 `contentHash` for idempotency, and replaces stale chunks atomically.
2. **Chunking (`src/lib/rag/chunker.ts`):** Normalizes whitespace and splits documents into ~650-character chunks with 120-character overlap on paragraph/sentence boundaries.
3. **Embedding (`src/lib/rag/embeddings.ts`):** Uses Gemini `embedContent` (`EMBEDDING_MODEL`) when supported by the API key, or falls back transparently to a deterministic L2-normalized 768-dim feature-hashed unigram/bigram/trigram vector (`local-ngram-768`) with SHA-256 caching.
4. **Vector Search (`src/lib/rag/vector-store.ts`):** Queries `KnowledgeChunk."embeddingVector" <=> $1::vector` via Supabase `pgvector` HNSW index when populated, or falls back to Prisma + in-process cosine similarity.
5. **Grounded Synthesis (`src/lib/rag/llm.ts`):** Injects verified agent findings and `[S1]`/`[S2]` excerpts into Gemini (`gemini-flash-latest`) with prompt-injection guards, or falls back to `extractive-grounded-fallback`.

## 12. AI Report Classification

`src/lib/ai.ts` (`analyzeReport`) classifies incoming reports across 10 civic categories (`POTHOLE`, `STREETLIGHT`, `WATER_LEAK`, `SANITATION`, `TRAFFIC_SIGNAL`, `SIDEWALK`, `GRAFFITI`, `PARK_FACILITY`, `DRAINAGE`, `OTHER`) using Gemini when `GEMINI_API_KEY` is configured or a weighted infrastructure taxonomy fallback (`local-heuristic`).

## 13. Duplicate Detection

`findPotentialDuplicates` (`src/lib/ai.ts`) combines **Haversine spatial distance** (within 300m–1000m) and **Jaccard token similarity** (`0.55 * textSim + 0.45 * spatialScore + categoryBonus`) against active reports, flagging matches (`>= 0.60`) with tracking code links before and after submission.

## 14. Severity and SLA Scoring

Reports receive an explainable priority score (`P10`–`P99`), severity tier, and SLA target:
- **CRITICAL (`>= 80`):** 12-hour SLA
- **HIGH (`62–79`):** 24-hour SLA
- **MEDIUM (`40–61`):** 72-hour SLA
- **LOW (`< 40`):** 120-hour SLA

## 15. Maps and Geolocation

Interactive **OpenStreetMap + Leaflet** components (`LeafletMap.tsx`, `LocationPicker.tsx`) render color-coded status markers, popup tracking cards, geographic hotspot circles, browser GPS capture, and drag-to-pin coordinate selection, with Dark Mode tile/popup styling and single-mount teardown safety.

## 16. Open311 Integration

CivicPulse exposes **Open311 GeoReport v2** compatible endpoints:
- `GET /api/open311/v2/services` — Service catalog with Open311 `service_code` mappings
- `GET /api/open311/v2/requests` — Public service request feed (`?status=open|closed`)

## 17. Authentication and Security

- **Password Hashing:** Salted `crypto.scryptSync` (64-byte key) verified via `crypto.timingSafeEqual`.
- **Sessions:** CSPRNG 32-byte tokens stored as SHA-256 hashes in `Session` and transmitted via `HttpOnly; SameSite=Lax` cookies (`Secure` auto-enabled on Vercel).
- **RBAC & Validation:** Server-side `requireAuth()` and `requireRole()` on every protected route; Zod schemas on all inputs; rate limiting (`src/lib/rate-limit.ts`); security headers in `next.config.mjs`; full `AuditLog` trail.

## 18. OTP Verification Flow

```mermaid
sequenceDiagram
    participant U as User
    participant UI as Login / Register UI
    participant API as /api/auth/*
    participant DB as PostgreSQL (EmailOtp)
    participant Mail as Resend Email API

    U->>UI: Submit email + password
    UI->>API: POST /api/auth/login (or /register)
    API->>API: Verify credentials (scrypt) + rate limit
    API->>DB: Invalidate old OTPs & store SHA-256(code) (5m TTL, max 5 tries)
    API->>Mail: Send branded 6-digit OTP email
    API-->>UI: { requiresOtp: true, challengeId, emailMasked }
    U->>UI: Enter 6-digit OTP
    UI->>API: POST /api/auth/verify-otp
    API->>DB: Timing-safe hash verify + mark consumed
    API-->>UI: Set HttpOnly cp_session cookie & redirect by role
```

## 19. Database Design

Defined in `prisma/schema.prisma` (SQLite local) and `prisma/schema.postgresql.prisma` (Supabase production) with `prisma/migrations/pgvector_setup.sql`:
- **Core:** `User` (with `emailVerified`), `Session`, `EmailOtp`, `Report`, `ReportUpdate`, `Notification`, `AuditLog`
- **Multi-Agent RAG:** `KnowledgeDocument`, `KnowledgeChunk` (`embeddingJson` + `embeddingVector vector(768)`), `AIConversation`, `AIMessage`, `AgentExecutionLog`

## 20. Image Storage with Vercel Blob

`src/lib/storage.ts` validates image uploads by **magic bytes** (PNG, JPEG, WEBP, GIF) and size (`<= 5 MB`), generates UUID filenames, and uploads to **Vercel Blob** (`@vercel/blob`) in production. Citizen Before-Repair photos (`imageUrl`) and Staff After-Repair photos (`completionImageUrl`) are stored as separate URLs so original evidence is never overwritten.

## 21. Project Structure

```text
├── prisma/
│   ├── schema.prisma               # SQLite local schema
│   ├── schema.postgresql.prisma    # Supabase PostgreSQL + pgvector schema
│   ├── migrations/pgvector_setup.sql
│   └── seed.ts                     # Idempotent seed (users, reports, 7 knowledge docs)
├── scripts/vercel-build.mjs        # Auto-selects Postgres or SQLite Prisma schema
├── src/
│   ├── app/                        # Pages (/, /login, /register, /map, /report, /citizen, /maintenance, /admin, /ai-assistant, /reports/[id])
│   │   └── api/                    # REST + Open311 + Auth/OTP + AI/RAG + Uploads + Health
│   ├── components/                 # Navbar, AuthProvider, ThemeProvider, OtpVerificationCard, LeafletMap, LocationPicker, ui/Loading
│   └── lib/
│       ├── agents/                 # CoordinatorAgent + 5 Specialist Agents
│       ├── rag/                    # Chunker, embeddings, vector-store, llm, default-knowledge
│       ├── ai.ts, auth.ts, email.ts, otp.ts, storage.ts, validation.ts, env.ts, prisma.ts
└── tests/                          # unit.test.ts, rag.test.ts, otp.test.ts, api-e2e.test.ts, rag-e2e.test.ts
```

## 22. Installation and Local Setup

> On Windows PowerShell, use `npm.cmd` and `npx.cmd` if `npm.ps1` is blocked by execution policy.

```bash
git clone https://github.com/MohamedWael11/CivicPulse.git
cd CivicPulse
cp .env.example .env
npm install
npm run db:setup
npm run dev
```

## 23. Environment Variables

See `.env.example` for the full template (never commit real secrets):
- **Database:** `DATABASE_URL` (`file:./dev.db` locally; Supabase pooler URL in production), `DIRECT_URL` (optional)
- **Auth & OTP:** `SESSION_TTL_DAYS`, `COOKIE_SECURE`, `OTP_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`
- **Storage:** `BLOB_READ_WRITE_TOKEN`, `UPLOAD_MAX_BYTES`
- **AI / RAG:** `GEMINI_API_KEY`, `EMBEDDING_API_KEY`, `EMBEDDING_MODEL`, `LLM_MODEL`
- **App / Map:** `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_DEFAULT_LAT`, `NEXT_PUBLIC_DEFAULT_LNG`

## 24. Database Setup and Migrations

```bash
# Local SQLite:
npm run db:setup

# Production Supabase PostgreSQL (run once):
npx prisma db push --schema=prisma/schema.postgresql.prisma
# Execute prisma/migrations/pgvector_setup.sql in Supabase SQL Editor
npx tsx prisma/seed.ts
```

## 25. Running the Application

```bash
npm run dev      # Development server on http://localhost:3000
npm run build    # Production build
npm run start    # Production server
```

## 26. Testing

```bash
npm run lint          # ESLint (next/core-web-vitals)
npm run typecheck     # TypeScript strict check
npm run test:unit     # Unit tests (auth, RAG, OTP, validation, env)
npm run test:e2e      # Core Journeys A–D, OTP & RBAC E2E (requires running server + DB)
npm run test:rag-e2e  # Multi-Agent RAG Scenarios 1–5 & isolation E2E
```

## 27. Deployment

1. Connect the GitHub repository to **Vercel** (`vercel.json` automatically invokes `node scripts/vercel-build.mjs`).
2. Connect **Supabase PostgreSQL** (`DATABASE_URL`) and **Vercel Blob** (`BLOB_READ_WRITE_TOKEN`).
3. Configure `RESEND_API_KEY`, `EMAIL_FROM`, `OTP_SECRET`, and `GEMINI_API_KEY` in Vercel Project Settings.
4. Verify `GET /api/health` returns `"status": "ok"`, `"dbProvider": "postgresql"`, `"persistentDatabase": true`, `"storage": "vercel-blob"`.

## 28. API Documentation (Important Endpoints)

- **Auth & OTP:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/verify-otp`, `POST /api/auth/resend-otp`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Reports:** `GET/POST /api/reports`, `GET/PATCH/DELETE /api/reports/[id]`, `POST /api/reports/[id]/notes`, `POST /api/reports/[id]/upvote`
- **AI & RAG:** `POST /api/ai/analyze`, `POST /api/ai/chat`, `GET /api/ai/conversations`, `GET /api/ai/conversations/[id]`, `GET /api/ai/knowledge`, `POST /api/ai/knowledge/ingest`, `DELETE /api/ai/knowledge/[id]`
- **Operations & Standards:** `GET /api/analytics`, `GET /api/users`, `PATCH /api/users/[id]`, `GET/PATCH /api/notifications`, `GET /api/audit`, `POST /api/uploads`, `GET /api/health`, `GET /api/open311/v2/services`, `GET /api/open311/v2/requests`

## 29. Screenshots

CivicPulse has been visually verified on live production across desktop (`1440×900`) and mobile (`390×844`) viewports, including side-by-side Before/After repair photography, Admin verification queues, Multi-Agent RAG citations, and Light/Dark themes.

## 30. Future Improvements

- Upgrade `next` (`14.2.21`) and `recharts` (`2.15.0`) to their latest major/patched releases.
- Connect a Gemini/OpenAI key with `embedContent` support to upgrade vector embeddings from `local-ngram-768` to neural embeddings.
- Replace in-memory rate limiting (`src/lib/rate-limit.ts`) with distributed Redis/Upstash rate limiting across serverless regions.

## 31. License

This project is developed as part of the CivicPulse Civic Infrastructure Platform initiative. See repository terms for usage.
