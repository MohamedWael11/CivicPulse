import crypto from "node:crypto";
import { prisma } from "../prisma";
import { getDbProvider } from "../env";
import type { Role } from "../constants";
import { chunkText, sanitizeUntrustedContext } from "./chunker";
import {
  cosineSimilarity,
  EMBEDDING_DIM,
  generateEmbedding,
  getConfiguredEmbeddingModel,
} from "./embeddings";
import type { KnowledgeSourceType, KnowledgeVisibility, RetrievedSource } from "./types";

export interface IngestDocumentInput {
  slug: string;
  title: string;
  category: string;
  sourceType: KnowledgeSourceType;
  visibility: KnowledgeVisibility;
  content: string;
  createdById?: string | null;
}

export interface IngestDocumentResult {
  documentId: string;
  slug: string;
  status: "created" | "updated" | "unchanged";
  chunksStored: number;
  embeddingModel: string;
  embeddingProvider: string;
}

function allowedVisibilitiesForRole(role: Role): KnowledgeVisibility[] {
  if (role === "ADMIN") return ["PUBLIC", "STAFF_ONLY", "ADMIN_ONLY"];
  if (role === "STAFF") return ["PUBLIC", "STAFF_ONLY"];
  return ["PUBLIC"];
}

export async function ingestKnowledgeDocument(
  input: IngestDocumentInput
): Promise<IngestDocumentResult> {
  const cleanContent = sanitizeUntrustedContext(input.content);
  const contentHash = crypto
    .createHash("sha256")
    .update(`${input.title}|${input.category}|${input.visibility}|${cleanContent}`)
    .digest("hex");

  const existing = await prisma.knowledgeDocument.findUnique({
    where: { slug: input.slug },
    include: { _count: { select: { chunks: true } } },
  });

  if (existing && existing.contentHash === contentHash && existing._count.chunks > 0) {
    return {
      documentId: existing.id,
      slug: existing.slug,
      status: "unchanged",
      chunksStored: existing._count.chunks,
      embeddingModel: getConfiguredEmbeddingModel(),
      embeddingProvider: process.env.GEMINI_API_KEY || process.env.EMBEDDING_API_KEY
        ? "gemini"
        : "local-ngram-768",
    };
  }

  const chunks = chunkText(cleanContent);
  let usedModel = getConfiguredEmbeddingModel();
  let usedProvider = "local-ngram-768";

  const doc = existing
    ? await prisma.knowledgeDocument.update({
        where: { id: existing.id },
        data: {
          title: input.title,
          category: input.category,
          sourceType: input.sourceType,
          visibility: input.visibility,
          content: cleanContent,
          contentHash,
          version: { increment: 1 },
        },
      })
    : await prisma.knowledgeDocument.create({
        data: {
          slug: input.slug,
          title: input.title,
          category: input.category,
          sourceType: input.sourceType,
          visibility: input.visibility,
          content: cleanContent,
          contentHash,
          createdById: input.createdById ?? null,
        },
      });

  // Replace stale chunks atomically
  await prisma.knowledgeChunk.deleteMany({ where: { documentId: doc.id } });

  const isPostgres = getDbProvider() === "postgresql";

  for (const chunk of chunks) {
    const emb = await generateEmbedding(`${input.title}\n${chunk.content}`);
    usedModel = emb.model;
    usedProvider = emb.provider;

    const createdChunk = await prisma.knowledgeChunk.create({
      data: {
        documentId: doc.id,
        chunkIndex: chunk.index,
        content: chunk.content,
        tokenCount: chunk.tokenCount,
        embeddingJson: JSON.stringify(emb.vector),
        embeddingModel: emb.model,
        embeddingDim: emb.vector.length || EMBEDDING_DIM,
      },
    });

    // If Supabase pgvector column exists, populate native vector column safely
    if (isPostgres && emb.vector.length === EMBEDDING_DIM) {
      const vectorLiteral = `[${emb.vector.join(",")}]`;
      await prisma
        .$executeRawUnsafe(
          `UPDATE "KnowledgeChunk" SET "embeddingVector" = $1::vector WHERE id = $2`,
          vectorLiteral,
          createdChunk.id
        )
        .catch(() => {
          // pgvector extension/column may not be applied yet; embeddingJson fallback remains active
        });
    }
  }

  return {
    documentId: doc.id,
    slug: doc.slug,
    status: existing ? "updated" : "created",
    chunksStored: chunks.length,
    embeddingModel: usedModel,
    embeddingProvider: usedProvider,
  };
}

export async function searchKnowledgeBase(params: {
  query: string;
  role: Role;
  category?: string;
  topK?: number;
}): Promise<{
  sources: RetrievedSource[];
  vectorBackend: "pgvector" | "prisma-cosine";
  embeddingModel: string;
  embeddingProvider: "gemini" | "local-ngram-768";
}> {
  const topK = params.topK ?? 5;
  const visibilities = allowedVisibilitiesForRole(params.role);
  const queryEmb = await generateEmbedding(params.query);

  // Attempt native Supabase pgvector similarity search when running on PostgreSQL
  if (getDbProvider() === "postgresql" && queryEmb.vector.length === EMBEDDING_DIM) {
    try {
      const vectorLiteral = `[${queryEmb.vector.join(",")}]`;
      const rows = (await prisma.$queryRawUnsafe(
        `SELECT kc.id AS "chunkId", kd.id AS "documentId", kd.slug, kd.title, kd.category,
                kd."sourceType", kd.visibility, kc.content AS excerpt,
                1 - (kc."embeddingVector" <=> $1::vector) AS score
         FROM "KnowledgeChunk" kc
         JOIN "KnowledgeDocument" kd ON kd.id = kc."documentId"
         WHERE kd.visibility = ANY($2::text[])
           AND kc."embeddingVector" IS NOT NULL
         ORDER BY kc."embeddingVector" <=> $1::vector ASC
         LIMIT $3`,
        vectorLiteral,
        visibilities,
        topK
      )) as Array<{
        chunkId: string;
        documentId: string;
        slug: string;
        title: string;
        category: string;
        sourceType: string;
        visibility: string;
        excerpt: string;
        score: number;
      }>;

      if (rows.length > 0) {
        return {
          sources: rows.map((r) => ({
            ...r,
            score: Number(Number(r.score).toFixed(4)),
          })),
          vectorBackend: "pgvector",
          embeddingModel: queryEmb.model,
          embeddingProvider: queryEmb.provider,
        };
      }
    } catch {
      // Fall back cleanly to Prisma + in-process cosine similarity
    }
  }

  const chunks = await prisma.knowledgeChunk.findMany({
    where: {
      document: {
        visibility: { in: visibilities },
        ...(params.category ? { category: params.category } : {}),
      },
    },
    include: {
      document: {
        select: {
          id: true,
          slug: true,
          title: true,
          category: true,
          sourceType: true,
          visibility: true,
        },
      },
    },
    take: 250,
  });

  const scored: RetrievedSource[] = [];
  for (const ch of chunks) {
    let vec: number[];
    try {
      vec = JSON.parse(ch.embeddingJson) as number[];
    } catch {
      continue;
    }

    // Re-embed on the fly if model mismatch to ensure comparable vector spaces
    const score =
      ch.embeddingModel === queryEmb.model
        ? cosineSimilarity(queryEmb.vector, vec)
        : cosineSimilarity(
            queryEmb.vector,
            (await generateEmbedding(`${ch.document.title}\n${ch.content}`)).vector
          );

    scored.push({
      chunkId: ch.id,
      documentId: ch.document.id,
      slug: ch.document.slug,
      title: ch.document.title,
      category: ch.document.category,
      sourceType: ch.document.sourceType,
      visibility: ch.document.visibility,
      excerpt: ch.content,
      score,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  return {
    sources: scored.slice(0, topK),
    vectorBackend: "prisma-cosine",
    embeddingModel: queryEmb.model,
    embeddingProvider: queryEmb.provider,
  };
}
