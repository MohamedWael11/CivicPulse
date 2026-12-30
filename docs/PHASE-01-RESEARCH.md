# CivicPulse — Phase 1: Environment Audit & Market Research

**Owner:** Agent 3 (Market Research Specialist) & Agent 1 (CTO / Orchestrator)  
**Status:** Complete  
**Date:** 2026-12-30  

---

## 1. Environment & Capability Audit

Verified directly in `d:\Downloads\test project`:

| Capability | Status | Notes |
|---|---|---|
| Workspace | Empty | Ready for greenfield initialization |
| Node.js | `v22.12.0` | Installed and verified |
| npm | `npm.cmd` / `npx.cmd` | `npm.ps1` blocked by PowerShell ExecutionPolicy; use `.cmd` wrappers |
| pnpm | Not installed | Use `npm.cmd` |
| Git | `2.47.0.windows.2` | Installed and verified |
| Docker | Not installed | Will deliver production `Dockerfile` & `docker-compose.yml`; local build/test runs natively |
| PostgreSQL (`psql`) | Not installed | Use Prisma with SQLite (`file:./dev.db`) for verified local persistence + PostgreSQL `docker-compose.yml` & `prisma/schema.postgresql.prisma` for production deployment |
| Python | `3.13.9` | Installed |
| Multi-agent execution | Sequential role simulation | Executed as 15 clearly defined engineering roles sharing one codebase, one task board, and phase handovers (no fabricated concurrent agent claims) |
| External AI API Keys | Not configured | Build real Gemini/OpenAI integration boundary with transparent, deterministic local fallback (keyword/metadata/EXIF/heuristic classifier + Haversine & text-similarity duplicate detector + severity/priority scoring) |

---

## 2. Market Research (Grounded in Live Sources)

### Existing Platforms Evaluated

1. **FixMyStreet (mySociety)**
   - **Model:** Open-source (AGPL) / Social Enterprise.
   - **Strengths:** Public transparency, straightforward citizen reporting with map pinning, decentralized authority routing, Open311 compatibility.
   - **Limitations:** Primarily reactive; relies on citizens reporting issues manually; duplicate submissions can create triage overhead without strong automated detection.
   - **Source:** [fixmystreet.org](https://www.fixmystreet.org/), [fixmystreet.com](https://www.fixmystreet.com/)

2. **SeeClickFix (CivicPlus)**
   - **Model:** Proprietary cloud-based SaaS.
   - **Strengths:** Deep North American municipal CRM workflows, geotagging, multimedia uploads, status tracking, AI-assisted categorization.
   - **Limitations:** Closed ecosystem with vendor lock-in and higher cost for small/mid-size municipalities.
   - **Source:** [mark-a-spot.com](https://www.mark-a-spot.com/), [civicplus.help](https://www.civicplus.help/)

3. **Open311 GeoReport v2 Standard**
   - **Core endpoints:** `GET /services.json`, `GET /services/{service_code}.json`, `POST /requests.json`, `GET /requests.json`, `GET /requests/{service_request_id}.json`.
   - **Opportunity:** Exposing Open311-compatible read/write endpoints makes CivicPulse interoperable with third-party civic apps and GIS tools.
   - **Source:** [apiary.io](https://open311.apiary.io/), [sentra311.com](https://www.sentra311.com/)

### Verified Market Gaps & CivicPulse Differentiation

| Market Gap | CivicPulse Response |
|---|---|
| **Duplicate triage fatigue** | Automatic Haversine spatial + text similarity duplicate detection on every report submission, flagging possible duplicates with similarity score and link |
| **The "notification black hole"** | Complete closed-loop lifecycle: Citizen → Admin triage → Maintenance crew assignment → Field updates + **photo resolution verification** → Admin closure → Live citizen timeline & notification feed |
| **Opaque prioritization** | Explainable AI severity & urgency scoring engine returning score (0–100), severity tier (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`), recommended SLA, and contributing factors |
| **Proprietary lock-in** | Open-stack, Docker-ready architecture with **Open311 GeoReport v2 compatibility** (`/api/open311/v2/services` & `/api/open311/v2/requests`) |
| **Reactive blind spots** | Geographical hotspot clustering analysis on the Operations Analytics dashboard to identify recurring infrastructure failure zones |

---

## 3. Research Constraints & Integrity Note

- All competitor observations above are grounded in retrieved web search results (FixMyStreet, SeeClickFix/CivicPlus, Open311 GeoReport v2).
- No proprietary pricing figures, internal customer metrics, or unverified adoption numbers were fabricated.
