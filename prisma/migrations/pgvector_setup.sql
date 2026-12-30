-- CivicPulse — Supabase PostgreSQL pgvector Migration (Idempotent & Safe)
-- Run once on Supabase SQL Editor or via psql after `prisma db push --schema=prisma/schema.postgresql.prisma`

CREATE EXTENSION IF NOT EXISTS vector;

-- Add native pgvector column (768 dims for Gemini text-embedding-004)
ALTER TABLE "KnowledgeChunk"
  ADD COLUMN IF NOT EXISTS "embeddingVector" vector(768);

-- Create HNSW index for fast cosine similarity search
CREATE INDEX IF NOT EXISTS "KnowledgeChunk_embeddingVector_hnsw_idx"
  ON "KnowledgeChunk"
  USING hnsw ("embeddingVector" vector_cosine_ops);
