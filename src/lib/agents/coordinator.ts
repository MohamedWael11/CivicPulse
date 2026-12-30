import { prisma } from "../prisma";
import { getConfiguredEmbeddingModel } from "../rag/embeddings";
import { synthesizeGroundedAnswer } from "../rag/llm";
import type {
  AgentName,
  AgentOutput,
  AgentTrace,
  OrchestratorContext,
  RagChatResponse,
  RetrievedSource,
} from "../rag/types";
import {
  extractTrackingCode,
  inferCategoryFromQuestion,
  runAnalyticsAgent,
  runCitizenSupportAgent,
  runKnowledgeRetrievalAgent,
  runMaintenanceAgent,
  runReportAnalysisAgent,
} from "./specialists";

export type QueryIntent =
  | "STATUS_INQUIRY"
  | "MAINTENANCE_GUIDANCE"
  | "REPORT_ANALYSIS"
  | "ANALYTICS_TRENDS"
  | "GENERAL_KNOWLEDGE"
  | "OUT_OF_SCOPE";

const AGENT_TIMEOUT_MS = 8000;

export function classifyIntent(question: string): QueryIntent {
  const q = question.toLowerCase();
  const hasTracking = Boolean(extractTrackingCode(question));

  if (
    q.includes("trend") ||
    q.includes("hotspot") ||
    q.includes("statistics") ||
    q.includes("analytics") ||
    q.includes("increasing") ||
    q.includes("recurring") ||
    q.includes("how many")
  ) {
    return "ANALYTICS_TRENDS";
  }

  if (
    q.includes("repair") ||
    q.includes("fix") ||
    q.includes("procedure") ||
    q.includes("maintenance") ||
    q.includes("guideline") ||
    q.includes("sop") ||
    q.includes("how do we") ||
    q.includes("how should")
  ) {
    return "MAINTENANCE_GUIDANCE";
  }

  if (
    hasTracking ||
    q.includes("my report") ||
    q.includes("status") ||
    q.includes("tracking") ||
    q.includes("update") ||
    q.includes("assigned")
  ) {
    return "STATUS_INQUIRY";
  }

  if (
    q.includes("duplicate") ||
    q.includes("severity") ||
    q.includes("priority") ||
    q.includes("analyze") ||
    q.includes("report")
  ) {
    return "REPORT_ANALYSIS";
  }

  if (
    q.includes("pothole") ||
    q.includes("water") ||
    q.includes("leak") ||
    q.includes("streetlight") ||
    q.includes("drain") ||
    q.includes("waste") ||
    q.includes("trash") ||
    q.includes("sidewalk") ||
    q.includes("traffic") ||
    q.includes("civicpulse") ||
    q.includes("sla") ||
    q.includes("open311")
  ) {
    return "GENERAL_KNOWLEDGE";
  }

  return "GENERAL_KNOWLEDGE";
}

async function runWithTimeout(
  agent: AgentName,
  fn: () => Promise<AgentOutput>
): Promise<AgentOutput> {
  const start = Date.now();
  try {
    return await Promise.race([
      fn(),
      new Promise<AgentOutput>((_, reject) =>
        setTimeout(() => reject(new Error("Agent timed out")), AGENT_TIMEOUT_MS)
      ),
    ]);
  } catch (err) {
    const isTimeout = err instanceof Error && err.message.includes("timed out");
    return {
      agent,
      status: isTimeout ? "TIMEOUT" : "FAILED",
      durationMs: Date.now() - start,
      summary: err instanceof Error ? err.message : "Agent execution error",
      findings: [],
      sources: [],
    };
  }
}

export async function runMultiAgentRag(params: {
  question: string;
  ctx: OrchestratorContext;
}): Promise<RagChatResponse> {
  const totalStart = Date.now();
  const intent = classifyIntent(params.question);
  const category = inferCategoryFromQuestion(params.question);

  // Select specialized agents based on intent (avoid unnecessary calls)
  const tasks: Promise<AgentOutput>[] = [];

  // Knowledge Retrieval Agent runs for guidance, general knowledge, and trends
  let vectorBackend: "pgvector" | "prisma-cosine" = "prisma-cosine";
  let embeddingModel = getConfiguredEmbeddingModel();
  let embeddingProvider: "gemini" | "local-ngram-768" =
    process.env.GEMINI_API_KEY || process.env.EMBEDDING_API_KEY
      ? "gemini"
      : "local-ngram-768";

  if (
    intent === "GENERAL_KNOWLEDGE" ||
    intent === "MAINTENANCE_GUIDANCE" ||
    intent === "ANALYTICS_TRENDS" ||
    intent === "REPORT_ANALYSIS"
  ) {
    tasks.push(
      runWithTimeout("KnowledgeRetrievalAgent", async () => {
        const res = await runKnowledgeRetrievalAgent({
          question: params.question,
          ctx: params.ctx,
          category,
        });
        vectorBackend = res.vectorBackend;
        embeddingModel = res.embeddingModel;
        embeddingProvider = res.embeddingProvider;
        return res;
      })
    );
  }

  if (intent === "STATUS_INQUIRY") {
    tasks.push(
      runWithTimeout("CitizenSupportAgent", () =>
        runCitizenSupportAgent({ question: params.question, ctx: params.ctx })
      )
    );
  }

  if (intent === "REPORT_ANALYSIS" || intent === "ANALYTICS_TRENDS") {
    tasks.push(
      runWithTimeout("ReportAnalysisAgent", () =>
        runReportAnalysisAgent({
          question: params.question,
          ctx: params.ctx,
          category,
        })
      )
    );
  }

  if (intent === "MAINTENANCE_GUIDANCE") {
    tasks.push(
      runWithTimeout("MaintenanceAgent", () =>
        runMaintenanceAgent({
          question: params.question,
          ctx: params.ctx,
          category,
        })
      )
    );
  }

  if (intent === "ANALYTICS_TRENDS") {
    tasks.push(
      runWithTimeout("AnalyticsAgent", () =>
        runAnalyticsAgent({
          question: params.question,
          ctx: params.ctx,
          category,
        })
      )
    );
  }

  // Execute selected specialist agents in parallel
  const outputs = await Promise.all(tasks);

  // Deduplicate retrieved sources by chunkId, preserving highest score
  const sourceMap = new Map<string, RetrievedSource>();
  for (const out of outputs) {
    for (const s of out.sources) {
      const prev = sourceMap.get(s.chunkId);
      if (!prev || s.score > prev.score) {
        sourceMap.set(s.chunkId, s);
      }
    }
  }
  const mergedSources = Array.from(sourceMap.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  // Coordinator synthesizes final grounded response
  const coordStart = Date.now();
  const synthesis = await synthesizeGroundedAnswer({
    question: params.question,
    userRole: params.ctx.userRole,
    agentOutputs: outputs,
    sources: mergedSources,
  });

  const coordinatorTrace: AgentTrace = {
    agent: "CoordinatorAgent",
    status: "SUCCESS",
    durationMs: Date.now() - coordStart,
    summary: `Classified intent=${intent}; synthesized answer via ${synthesis.provider}.`,
  };

  const agentTraces: AgentTrace[] = [
    coordinatorTrace,
    ...outputs.map((o) => ({
      agent: o.agent,
      status: o.status,
      durationMs: o.durationMs,
      summary: o.summary,
    })),
  ];

  const agentsUsed = agentTraces
    .filter((t) => t.status === "SUCCESS")
    .map((t) => t.agent);

  // Persist conversation + messages + execution logs
  let conversationId = params.ctx.conversationId;
  if (conversationId) {
    const owned = await prisma.aIConversation.findFirst({
      where: { id: conversationId, userId: params.ctx.userId },
      select: { id: true },
    });
    if (!owned) conversationId = undefined;
  }

  if (!conversationId) {
    const conv = await prisma.aIConversation.create({
      data: {
        userId: params.ctx.userId,
        title: params.question.slice(0, 72),
      },
    });
    conversationId = conv.id;
  } else {
    await prisma.aIConversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });
  }

  const totalLatency = Date.now() - totalStart;
  const metadata = {
    latencyMs: totalLatency,
    embeddingModel,
    embeddingProvider,
    llmModel: synthesis.model,
    llmProvider: synthesis.provider,
    vectorBackend,
  };

  await prisma.aIMessage.createMany({
    data: [
      {
        conversationId,
        role: "USER",
        content: params.question,
      },
      {
        conversationId,
        role: "ASSISTANT",
        content: synthesis.answer,
        agentsUsed: JSON.stringify(agentsUsed),
        sourcesJson: JSON.stringify(mergedSources),
        metadataJson: JSON.stringify({ intent, ...metadata }),
      },
    ],
  });

  await prisma.agentExecutionLog
    .createMany({
      data: agentTraces.map((t) => ({
        conversationId,
        userId: params.ctx.userId,
        agentName: t.agent,
        status: t.status,
        durationMs: t.durationMs,
        summary: t.summary.slice(0, 500),
      })),
    })
    .catch(() => {});

  return {
    conversationId,
    answer: synthesis.answer,
    intent,
    agentsUsed,
    agentTraces,
    sources: mergedSources,
    metadata,
  };
}
