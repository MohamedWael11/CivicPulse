# CivicPulse Multi-Agent RAG System

This document describes the architecture, agents, RAG pipeline, vector database schema, security controls, APIs, and testing of the Multi-Agent RAG Assistant integrated into CivicPulse.

---

## 1. Architecture Diagram

```mermaid
flowchart TD
    U["User (/ai-assistant)"] -->|"POST /api/ai/chat"| API["API Gateway (Auth + Zod + Rate Limit)"]
    API --> C["Coordinator Agent"]
    C -->|"Intent Classification"| R{"Select Agents"}
    R -->|"Parallel Execution (with 8s timeout)"| K["Knowledge Retrieval Agent (RAG)"]
    R -->|"Parallel"| RA["Report Analysis Agent"]
    R -->|"Parallel"| M["Maintenance Agent"]
    R -->|"Parallel"| CS["Citizen Support Agent"]
    R -->|"Parallel"| AN["Analytics Agent"]

    K --> VS["Vector Store (pgvector / Prisma Cosine)"]
    M --> VS
    VS --> DB[("PostgreSQL / SQLite + pgvector")]
    RA --> DB
    CS --> DB
    AN --> DB

    K --> C
    RA --> C
    M --> C
    CS --> C
    AN --> C

    C -->|"Sanitized Context + Untrusted Data Guard"| LLM["Gemini LLM / Grounded Extractive Fallback"]
    LLM -->|"Answer + Citations + Traces"| U
```

---

## 2. Implemented Agents

| Agent | File | Responsibilities | RBAC & Safety Scope |
|---|---|---|---|
| **CoordinatorAgent** | `src/lib/agents/coordinator.ts` | Intent classification, selective parallel delegation, per-agent 8s timeout, error isolation, final grounded synthesis, execution logging | Runs under authenticated user's session context |
| **KnowledgeRetrievalAgent** | `src/lib/agents/specialists.ts` | Semantic vector search over chunked municipal guidelines & SOPs, relevance ranking, source citations | Filters documents by `visibility` (`PUBLIC`, `STAFF_ONLY`, `ADMIN_ONLY`) |
| **CitizenSupportAgent** | `src/lib/agents/specialists.ts` | Answers report status & tracking inquiries (`CP-YYYY-XXXX`), summarizes user's reports & latest updates | Enforces `reporterId === userId` for citizens; `assignedToId === userId` for staff |
| **ReportAnalysisAgent** | `src/lib/agents/specialists.ts` | Analyzes severity/priority rationale, retrieves authorized historical reports, detects nearby duplicates | Scoped strictly to caller's authorized reports |
| **MaintenanceAgent** | `src/lib/agents/specialists.ts` | Retrieves category-specific repair SOPs and safety recommendations | Advisory only; never claims repairs are completed |
| **AnalyticsAgent** | `src/lib/agents/specialists.ts` | Computes real DB totals, category breakdowns, and Haversine centroid hotspots | Restricted: `ADMIN` sees citywide metrics & hotspots; `STAFF` sees assigned workload; `CITIZEN` is blocked from admin analytics |

---

## 3. RAG Pipeline Stages

1. **Ingestion (`ingestKnowledgeDocument`)**: Accepts markdown/text documents, sanitizes untrusted instructions, computes SHA-256 `contentHash` for idempotency (skips unchanged documents).
2. **Cleaning & Chunking (`src/lib/rag/chunker.ts`)**: Normalizes whitespace/newlines, strips prompt-injection patterns, and splits text into ~650-character overlapping chunks (120-char overlap) respecting paragraph/sentence boundaries.
3. **Embedding Generation (`src/lib/rag/embeddings.ts`)**:
   - **Primary:** Gemini `text-embedding-004` (768-dim) when `EMBEDDING_API_KEY` or `GEMINI_API_KEY` is configured, with in-memory SHA-256 caching.
   - **Fallback:** Deterministic L2-normalized 768-dim feature-hashed unigram/bigram/trigram vector (`local-ngram-768`) when external keys are unavailable.
4. **Vector Storage (`src/lib/rag/vector-store.ts`)**:
   - Stores chunks + `embeddingJson` + `embeddingModel` in `KnowledgeChunk`.
   - On PostgreSQL with `prisma/migrations/pgvector_setup.sql` applied, populates `embeddingVector vector(768)` and queries via pgvector `<=>` cosine distance with an HNSW index.
   - Automatically falls back to Prisma + in-process cosine similarity if `pgvector` is not yet enabled.
5. **Grounded Synthesis (`src/lib/rag/llm.ts`)**: Injects verified agent findings and retrieved excerpts (`[S1]`, `[S2]`) into Gemini (`LLM_MODEL`, default `gemini-1.5-flash`) with untrusted-data framing, or falls back transparently to grounded extractive synthesis.

---

## 4. Database Models

Defined in both `prisma/schema.prisma` and `prisma/schema.postgresql.prisma`:
- `KnowledgeDocument` (slug, title, category, sourceType, visibility, contentHash, version)
- `KnowledgeChunk` (documentId, chunkIndex, content, tokenCount, embeddingJson, embeddingModel, embeddingDim) + `embeddingVector vector(768)` in `prisma/migrations/pgvector_setup.sql`
- `AIConversation` (userId, title)
- `AIMessage` (conversationId, role, content, agentsUsed, sourcesJson, metadataJson)
- `AgentExecutionLog` (conversationId, userId, agentName, status, durationMs, summary, errorMessage)

---

## 5. API Endpoints

| Method | Endpoint | Auth / Role | Description |
|---|---|---|---|
| `POST` | `/api/ai/chat` | Authenticated (Rate-limited: 25/min) | Runs Multi-Agent RAG orchestration and persists conversation |
| `GET` | `/api/ai/conversations` | Authenticated | Lists caller's own AI conversations |
| `GET` | `/api/ai/conversations/[id]` | Authenticated (Owner only) | Fetches messages for an owned conversation (`404` otherwise) |
| `GET` | `/api/ai/knowledge` | Authenticated (Role-filtered) | Lists knowledge documents permitted for caller's role |
| `POST` | `/api/ai/knowledge/ingest` | `ADMIN` only | Idempotently ingests/updates, chunks, and embeds a document |
| `DELETE` | `/api/ai/knowledge/[id]` | `ADMIN` only | Deletes a knowledge document and its chunks |

---

## 6. Environment Variables

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `GEMINI_API_KEY` | Optional | — | Enables Gemini LLM synthesis & embeddings |
| `EMBEDDING_API_KEY` | Optional | Falls back to `GEMINI_API_KEY` | Dedicated embedding API key |
| `EMBEDDING_MODEL` | Optional | `text-embedding-004` | Embedding model name |
| `LLM_MODEL` | Optional | `gemini-1.5-flash` | Gemini generation model |

---

## 7. Setup, Ingestion & Testing

```bash
# 1. Local SQLite setup & seed (includes 7 default knowledge documents)
npm run db:setup

# 2. Production Supabase pgvector setup (run once in Supabase SQL Editor after prisma db push)
# Execute: prisma/migrations/pgvector_setup.sql

# 3. Run unit & RAG tests
npm run test:unit

# 4. Run live Multi-Agent RAG E2E & security tests (with server running)
npm run test:rag-e2e
```

---

## 8. Known Limitations
- Without `GEMINI_API_KEY` / `EMBEDDING_API_KEY`, the system uses `local-ngram-768` embeddings and `extractive-fallback` synthesis (transparently reported in `metadata.embeddingProvider` and `metadata.llmProvider`).
- In-memory rate limiting (`src/lib/rate-limit.ts`) is per-instance on serverless; for strict distributed rate limiting across Vercel regions, back it with Redis/Upstash.
