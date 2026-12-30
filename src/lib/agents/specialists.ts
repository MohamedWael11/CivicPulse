import { prisma } from "../prisma";
import { detectHotspots, findPotentialDuplicates } from "../ai";
import { CATEGORY_LABELS, STATUS_LABELS, type Category, type ReportStatus } from "../constants";
import { searchKnowledgeBase } from "../rag/vector-store";
import type { AgentOutput, OrchestratorContext } from "../rag/types";

export function extractTrackingCode(text: string): string | null {
  const match = text.match(/\bCP-\d{4}-[A-Z0-9]{4,8}\b/i);
  return match ? match[0].toUpperCase() : null;
}

export function inferCategoryFromQuestion(text: string): Category | undefined {
  const q = text.toLowerCase();
  if (q.includes("pothole") || q.includes("asphalt") || q.includes("road")) return "POTHOLE";
  if (q.includes("water") || q.includes("leak") || q.includes("pipe") || q.includes("hydrant"))
    return "WATER_LEAK";
  if (q.includes("light") || q.includes("lamp")) return "STREETLIGHT";
  if (q.includes("trash") || q.includes("garbage") || q.includes("waste") || q.includes("sanitation"))
    return "SANITATION";
  if (q.includes("drain") || q.includes("sewer") || q.includes("flood")) return "DRAINAGE";
  if (q.includes("signal") || q.includes("traffic")) return "TRAFFIC_SIGNAL";
  if (q.includes("sidewalk") || q.includes("curb")) return "SIDEWALK";
  if (q.includes("graffiti")) return "GRAFFITI";
  if (q.includes("park")) return "PARK_FACILITY";
  return undefined;
}

function buildReportScopeWhere(ctx: OrchestratorContext) {
  if (ctx.userRole === "ADMIN") return {};
  if (ctx.userRole === "STAFF") return { assignedToId: ctx.userId };
  return { reporterId: ctx.userId };
}

export async function runKnowledgeRetrievalAgent(params: {
  question: string;
  ctx: OrchestratorContext;
  category?: Category;
}): Promise<AgentOutput & { vectorBackend: "pgvector" | "prisma-cosine"; embeddingModel: string; embeddingProvider: "gemini" | "local-ngram-768" }> {
  const start = Date.now();
  const res = await searchKnowledgeBase({
    query: params.question,
    role: params.ctx.userRole,
    category: params.category,
    topK: 4,
  });

  const relevant = res.sources.filter((s) => s.score >= 0.05);
  const findings =
    relevant.length > 0
      ? relevant.map(
          (s, i) =>
            `Retrieved [S${i + 1}] "${s.title}" (${s.sourceType}, relevance ${(
              s.score * 100
            ).toFixed(0)}%).`
        )
      : ["No matching documents found in the CivicPulse knowledge base."];

  return {
    agent: "KnowledgeRetrievalAgent",
    status: "SUCCESS",
    durationMs: Date.now() - start,
    summary: `Retrieved ${relevant.length} grounded knowledge chunk(s) via ${res.vectorBackend}.`,
    findings,
    sources: relevant,
    vectorBackend: res.vectorBackend,
    embeddingModel: res.embeddingModel,
    embeddingProvider: res.embeddingProvider,
  };
}

export async function runCitizenSupportAgent(params: {
  question: string;
  ctx: OrchestratorContext;
}): Promise<AgentOutput> {
  const start = Date.now();
  const trackingCode = extractTrackingCode(params.question);
  const scopeWhere = buildReportScopeWhere(params.ctx);

  if (trackingCode) {
    const exact = await prisma.report.findFirst({
      where: { trackingCode },
      include: {
        assignedTo: { select: { name: true, department: true } },
        updates: {
          where: params.ctx.userRole === "CITIZEN" ? { isInternal: false } : undefined,
          orderBy: { createdAt: "desc" },
          take: 3,
        },
      },
    });

    if (!exact) {
      return {
        agent: "CitizenSupportAgent",
        status: "SUCCESS",
        durationMs: Date.now() - start,
        summary: `Tracking code ${trackingCode} was not found.`,
        findings: [`No report with tracking code ${trackingCode} exists in CivicPulse.`],
        sources: [],
      };
    }

    // Strict ownership & RBAC enforcement
    const canAccess =
      params.ctx.userRole === "ADMIN" ||
      (params.ctx.userRole === "STAFF" && exact.assignedToId === params.ctx.userId) ||
      exact.reporterId === params.ctx.userId;

    if (!canAccess) {
      return {
        agent: "CitizenSupportAgent",
        status: "SUCCESS",
        durationMs: Date.now() - start,
        summary: `Blocked unauthorized access to ${trackingCode}.`,
        findings: [
          `Access denied: report ${trackingCode} belongs to another user or is not assigned to you.`,
        ],
        sources: [],
      };
    }

    const findings = [
      `Report ${exact.trackingCode} ("${exact.title}") is currently ${
        STATUS_LABELS[exact.status as ReportStatus] ?? exact.status
      } with ${exact.severity} severity (Priority P${exact.priorityScore}, SLA ${exact.slaHours}h).`,
      `Location: ${exact.address}${exact.neighborhood ? ` (${exact.neighborhood})` : ""}.`,
      exact.assignedTo
        ? `Assigned to ${exact.assignedTo.name} (${exact.assignedTo.department || "Field Operations"}).`
        : "Currently awaiting maintenance staff assignment.",
    ];

    if (exact.updates.length > 0) {
      findings.push(`Latest update: "${exact.updates[0].message}"`);
    }

    return {
      agent: "CitizenSupportAgent",
      status: "SUCCESS",
      durationMs: Date.now() - start,
      summary: `Retrieved authorized status for ${exact.trackingCode}.`,
      findings,
      sources: [],
      data: { reportId: exact.id, trackingCode: exact.trackingCode },
    };
  }

  const myReports = await prisma.report.findMany({
    where: scopeWhere,
    orderBy: { createdAt: "desc" },
    take: 5,
    select: {
      trackingCode: true,
      title: true,
      status: true,
      severity: true,
      priorityScore: true,
      address: true,
    },
  });

  if (myReports.length === 0) {
    return {
      agent: "CitizenSupportAgent",
      status: "SUCCESS",
      durationMs: Date.now() - start,
      summary: "No reports found for this user.",
      findings: [
        params.ctx.userRole === "STAFF"
          ? "You currently have no maintenance tasks assigned."
          : "You have not submitted any reports yet.",
      ],
      sources: [],
    };
  }

  const findings = myReports.map(
    (r) =>
      `${r.trackingCode}: "${r.title}" — ${
        STATUS_LABELS[r.status as ReportStatus] ?? r.status
      } (${r.severity}, P${r.priorityScore}) at ${r.address}.`
  );

  return {
    agent: "CitizenSupportAgent",
    status: "SUCCESS",
    durationMs: Date.now() - start,
    summary: `Summarized ${myReports.length} authorized report(s).`,
    findings,
    sources: [],
  };
}

export async function runReportAnalysisAgent(params: {
  question: string;
  ctx: OrchestratorContext;
  category?: Category;
}): Promise<AgentOutput> {
  const start = Date.now();
  const trackingCode = extractTrackingCode(params.question);
  const scopeWhere = buildReportScopeWhere(params.ctx);

  if (trackingCode) {
    const report = await prisma.report.findFirst({
      where: { trackingCode, ...scopeWhere },
    });

    if (!report) {
      return {
        agent: "ReportAnalysisAgent",
        status: "SUCCESS",
        durationMs: Date.now() - start,
        summary: `No authorized report ${trackingCode} to analyze.`,
        findings: [],
        sources: [],
      };
    }

    const duplicates = await findPotentialDuplicates({
      title: report.title,
      description: report.description,
      latitude: report.latitude,
      longitude: report.longitude,
      category: report.category,
      excludeId: report.id,
    });

    const findings = [
      `Report ${report.trackingCode} is categorized as ${
        CATEGORY_LABELS[report.category as Category] ?? report.category
      } with priority P${report.priorityScore}/99 (${report.severity}).`,
      report.aiSeverityReason
        ? `Severity rationale: ${report.aiSeverityReason}.`
        : "Severity estimated from infrastructure risk baseline.",
      duplicates.length > 0
        ? `Found ${duplicates.length} similar nearby/historical report(s), top match: ${
            duplicates[0].trackingCode
          } (${Math.round(duplicates[0].combinedScore * 100)}% similarity).`
        : "No nearby duplicate reports detected within 300m.",
    ];

    return {
      agent: "ReportAnalysisAgent",
      status: "SUCCESS",
      durationMs: Date.now() - start,
      summary: `Analyzed ${report.trackingCode} and checked duplicates.`,
      findings,
      sources: [],
    };
  }

  const matching = await prisma.report.findMany({
    where: {
      ...scopeWhere,
      ...(params.category ? { category: params.category } : {}),
    },
    orderBy: { priorityScore: "desc" },
    take: 5,
    select: {
      trackingCode: true,
      title: true,
      category: true,
      severity: true,
      priorityScore: true,
      neighborhood: true,
      status: true,
    },
  });

  const findings =
    matching.length > 0
      ? [
          `Found ${matching.length} matching authorized report(s)${
            params.category ? ` in ${CATEGORY_LABELS[params.category]}` : ""
          }: ` +
            matching
              .map(
                (r) =>
                  `${r.trackingCode} (${r.severity}, P${r.priorityScore}, ${
                    r.neighborhood || "Citywide"
                  })`
              )
              .join("; ") +
            ".",
        ]
      : ["No matching authorized historical reports found for this query."];

  return {
    agent: "ReportAnalysisAgent",
    status: "SUCCESS",
    durationMs: Date.now() - start,
    summary: `Analyzed ${matching.length} authorized report(s).`,
    findings,
    sources: [],
  };
}

export async function runMaintenanceAgent(params: {
  question: string;
  ctx: OrchestratorContext;
  category?: Category;
}): Promise<AgentOutput> {
  const start = Date.now();
  const trackingCode = extractTrackingCode(params.question);
  let targetCategory = params.category;
  let targetSeverity = "MEDIUM";

  if (trackingCode) {
    const scopeWhere = buildReportScopeWhere(params.ctx);
    const report = await prisma.report.findFirst({
      where: { trackingCode, ...scopeWhere },
      select: { category: true, severity: true, status: true },
    });
    if (report) {
      targetCategory = report.category as Category;
      targetSeverity = report.severity;
    }
  }

  const sopSearch = await searchKnowledgeBase({
    query: `${params.question} ${targetCategory || ""} repair maintenance procedure safety`,
    role: params.ctx.userRole,
    category: targetCategory,
    topK: 3,
  });

  const findings: string[] = [];
  if (targetCategory) {
    findings.push(
      `Maintenance guidance scoped to ${
        CATEGORY_LABELS[targetCategory] ?? targetCategory
      } (Severity: ${targetSeverity}).`
    );
  }
  if (sopSearch.sources.length > 0) {
    findings.push(
      `Recommended procedure based on "${sopSearch.sources[0].title}": ${sopSearch.sources[0].excerpt.slice(
        0,
        240
      )}...`
    );
  } else {
    findings.push(
      "No specific maintenance SOP document matched in the knowledge base; follow standard municipal safety perimeter protocols."
    );
  }
  findings.push(
    "Advisory only: field repairs must be verified with an uploaded completion photo before closure."
  );

  return {
    agent: "MaintenanceAgent",
    status: "SUCCESS",
    durationMs: Date.now() - start,
    summary: `Prepared maintenance recommendations (${sopSearch.sources.length} SOP chunk(s)).`,
    findings,
    sources: sopSearch.sources.filter((s) => s.score >= 0.05),
  };
}

export async function runAnalyticsAgent(params: {
  question: string;
  ctx: OrchestratorContext;
  category?: Category;
}): Promise<AgentOutput> {
  const start = Date.now();

  if (params.ctx.userRole === "CITIZEN") {
    return {
      agent: "AnalyticsAgent",
      status: "SKIPPED",
      durationMs: Date.now() - start,
      summary: "Citywide operational analytics are restricted to Administrators.",
      findings: [
        "Citywide operational analytics and internal hotspots are restricted to Administrator accounts.",
      ],
      sources: [],
    };
  }

  const where =
    params.ctx.userRole === "STAFF"
      ? { assignedToId: params.ctx.userId }
      : params.category
      ? { category: params.category }
      : {};

  const reports = await prisma.report.findMany({
    where,
    select: {
      category: true,
      severity: true,
      status: true,
      priorityScore: true,
      latitude: true,
      longitude: true,
      neighborhood: true,
    },
  });

  const total = reports.length;
  const open = reports.filter((r) => !["RESOLVED", "REJECTED"].includes(r.status)).length;
  const resolved = reports.filter((r) => r.status === "RESOLVED").length;
  const critical = reports.filter(
    (r) => r.severity === "CRITICAL" && !["RESOLVED", "REJECTED"].includes(r.status)
  ).length;

  const byCat = new Map<string, number>();
  for (const r of reports) {
    byCat.set(r.category, (byCat.get(r.category) ?? 0) + 1);
  }
  const topCategories = Array.from(byCat.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([c, n]) => `${CATEGORY_LABELS[c as Category] ?? c}: ${n}`)
    .join(", ");

  const hotspots = params.ctx.userRole === "ADMIN" ? detectHotspots(reports) : [];

  const findings = [
    `Live database metrics (${
      params.ctx.userRole === "ADMIN" ? "Citywide" : "Your Assigned Tasks"
    }): ${total} total, ${open} open (${critical} critical), ${resolved} resolved.`,
  ];

  if (topCategories) {
    findings.push(`Top categories: ${topCategories}.`);
  }
  if (hotspots.length > 0) {
    findings.push(
      `Detected geographic hotspots: ${hotspots
        .map(
          (h) =>
            `${h.neighborhood} (${h.count} reports, dominant: ${h.dominantCategory.replace(
              "_",
              " "
            )}, avg P${h.avgPriority})`
        )
        .join("; ")}.`
    );
  }

  return {
    agent: "AnalyticsAgent",
    status: "SUCCESS",
    durationMs: Date.now() - start,
    summary: `Computed real DB metrics across ${total} report(s) and ${hotspots.length} hotspot(s).`,
    findings,
    sources: [],
  };
}
