import crypto from "node:crypto";

export const EMBEDDING_DIM = 768;

export interface EmbeddingResult {
  vector: number[];
  model: string;
  provider: "gemini" | "local-ngram-768";
  cached: boolean;
}

const embeddingCache = new Map<string, EmbeddingResult>();
const MAX_CACHE_ENTRIES = 500;

export function getConfiguredEmbeddingModel(): string {
  const apiKey = process.env.EMBEDDING_API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) return "local-ngram-768";
  return process.env.EMBEDDING_MODEL || "text-embedding-004";
}

function hashToIndex(token: string, dim: number): number {
  let h = 2166136261;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % dim;
}

function hashSign(token: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) {
    h = Math.imul(h ^ token.charCodeAt(i), 0x01000193);
  }
  return (h & 1) === 0 ? 1 : -1;
}

/**
 * Deterministic L2-normalized 768-dim feature-hashed unigram + bigram vector.
 * Used transparently when no external embedding API key is configured.
 */
export function generateLocalEmbedding(text: string): number[] {
  const vec = new Array<number>(EMBEDDING_DIM).fill(0);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const idx = hashToIndex(`u:${tok}`, EMBEDDING_DIM);
    vec[idx] += hashSign(`s:${tok}`) * 1.0;

    // Character trigram subwords for morphological similarity (e.g. pothole/potholes, leak/leaking)
    if (tok.length >= 4) {
      for (let j = 0; j <= tok.length - 3; j++) {
        const tri = tok.slice(j, j + 3);
        const triIdx = hashToIndex(`c:${tri}`, EMBEDDING_DIM);
        vec[triIdx] += hashSign(`cs:${tri}`) * 0.35;
      }
    }

    // Word bigrams
    if (i + 1 < tokens.length) {
      const bi = `${tok}_${tokens[i + 1]}`;
      const biIdx = hashToIndex(`b:${bi}`, EMBEDDING_DIM);
      vec[biIdx] += hashSign(`bs:${bi}`) * 0.7;
    }
  }

  let norm = 0;
  for (let i = 0; i < EMBEDDING_DIM; i++) {
    norm += vec[i] * vec[i];
  }
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < EMBEDDING_DIM; i++) {
      vec[i] = Number((vec[i] / norm).toFixed(6));
    }
  }
  return vec;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Number((dot / denom).toFixed(4));
}

export async function generateEmbedding(text: string): Promise<EmbeddingResult> {
  const clean = text.trim().slice(0, 8000);
  const apiKey = process.env.EMBEDDING_API_KEY || process.env.GEMINI_API_KEY;
  const model = getConfiguredEmbeddingModel();
  const cacheKey = crypto
    .createHash("sha256")
    .update(`${model}:${clean}`)
    .digest("hex");

  const existing = embeddingCache.get(cacheKey);
  if (existing) {
    return { ...existing, cached: true };
  }

  if (apiKey) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:embedContent?key=${encodeURIComponent(apiKey)}`;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: `models/${model}`,
          content: { parts: [{ text: clean }] },
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (res.ok) {
        const data = await res.json();
        const values = data?.embedding?.values;
        if (Array.isArray(values) && values.length > 0) {
          const result: EmbeddingResult = {
            vector: values.map(Number),
            model,
            provider: "gemini",
            cached: false,
          };
          if (embeddingCache.size >= MAX_CACHE_ENTRIES) {
            const firstKey = embeddingCache.keys().next().value;
            if (firstKey) embeddingCache.delete(firstKey);
          }
          embeddingCache.set(cacheKey, result);
          return result;
        }
      }
    } catch {
      // Fall through to local deterministic embedding fallback
    }
  }

  const localResult: EmbeddingResult = {
    vector: generateLocalEmbedding(clean),
    model: "local-ngram-768",
    provider: "local-ngram-768",
    cached: false,
  };
  if (embeddingCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = embeddingCache.keys().next().value;
    if (firstKey) embeddingCache.delete(firstKey);
  }
  embeddingCache.set(cacheKey, localResult);
  return localResult;
}
