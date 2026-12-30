import type { Role } from "../constants";

export type KnowledgeVisibility = "PUBLIC" | "STAFF_ONLY" | "ADMIN_ONLY";
export type KnowledgeSourceType = "GUIDELINE" | "SOP" | "POLICY" | "FAQ";

export interface RetrievedSource {
  chunkId: string;
  documentId: string;
  slug: string;
  title: string;
  category: string;
  sourceType: string;
  visibility: string;
  excerpt: string;
  score: number;
}

export type AgentName =
  | "CoordinatorAgent"
  | "ReportAnalysisAgent"
  | "KnowledgeRetrievalAgent"
  | "MaintenanceAgent"
  | "CitizenSupportAgent"
  | "AnalyticsAgent";

export interface AgentTrace {
  agent: AgentName;
  status: "SUCCESS" | "FAILED" | "SKIPPED" | "TIMEOUT";
  durationMs: number;
  summary: string;
}

export interface OrchestratorContext {
  userId: string;
  userRole: Role;
  userName: string;
  conversationId?: string;
}

export interface AgentOutput {
  agent: AgentName;
  status: "SUCCESS" | "FAILED" | "SKIPPED" | "TIMEOUT";
  durationMs: number;
  summary: string;
  findings: string[];
  sources: RetrievedSource[];
  data?: Record<string, unknown>;
}

export interface RagChatResponse {
  conversationId: string;
  answer: string;
  intent: string;
  agentsUsed: AgentName[];
  agentTraces: AgentTrace[];
  sources: RetrievedSource[];
  metadata: {
    latencyMs: number;
    embeddingModel: string;
    embeddingProvider: "gemini" | "local-ngram-768";
    llmModel: string;
    llmProvider: "gemini" | "extractive-fallback";
    vectorBackend: "pgvector" | "prisma-cosine";
  };
}
