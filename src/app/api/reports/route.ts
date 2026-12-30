import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit, requireAuth } from "@/lib/auth";
import { createReportSchema } from "@/lib/validation";
import { analyzeReport } from "@/lib/ai";
import { generateTrackingCode, haversineDistanceKm } from "@/lib/utils";
import { getDbProvider } from "@/lib/env";
import type { Prisma } from "@prisma/client";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const status = sp.get("status") || undefined;
    const category = sp.get("category") || undefined;
    const severity = sp.get("severity") || undefined;
    const search = sp.get("search")?.trim() || undefined;
    const assignedTo = sp.get("assignedTo") || undefined;
    const mine = sp.get("mine") === "true";
    const sort = sp.get("sort") || "newest";
    const page = Math.max(1, Number(sp.get("page") || "1"));
    const limit = Math.min(100, Math.max(1, Number(sp.get("limit") || "50")));
    const nearLat = sp.get("nearLat") ? Number(sp.get("nearLat")) : null;
    const nearLng = sp.get("nearLng") ? Number(sp.get("nearLng")) : null;
    const radiusKm = sp.get("radiusKm") ? Number(sp.get("radiusKm")) : 3;

    const currentUser = await getCurrentUser();
    const where: Prisma.ReportWhereInput = {};

    if (status && status !== "ALL") where.status = status;
    if (category && category !== "ALL") where.category = category;
    if (severity && severity !== "ALL") where.severity = severity;

    if (mine) {
      if (!currentUser) {
        return NextResponse.json({ error: "Authentication required" }, { status: 401 });
      }
      where.reporterId = currentUser.id;
    }

    if (assignedTo === "me") {
      if (!currentUser) {
        return NextResponse.json({ error: "Authentication required" }, { status: 401 });
      }
      where.assignedToId = currentUser.id;
    } else if (assignedTo === "unassigned") {
      where.assignedToId = null;
    } else if (assignedTo) {
      where.assignedToId = assignedTo;
    }

    if (search) {
      const textFilter =
        getDbProvider() === "postgresql"
          ? ({ contains: search, mode: "insensitive" } as unknown as Prisma.StringFilter)
          : { contains: search };
      where.OR = [
        { title: textFilter },
        { description: textFilter },
        { address: textFilter },
        { trackingCode: textFilter },
        { neighborhood: textFilter },
      ];
    }

    let orderBy: Prisma.ReportOrderByWithRelationInput = { createdAt: "desc" };
    if (sort === "priority") orderBy = { priorityScore: "desc" };
    else if (sort === "oldest") orderBy = { createdAt: "asc" };
    else if (sort === "upvotes") orderBy = { upvotes: "desc" };

    const [reports, total] = await Promise.all([
      prisma.report.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          reporter: { select: { id: true, name: true, role: true } },
          assignedTo: { select: { id: true, name: true, department: true } },
          duplicateOf: { select: { id: true, trackingCode: true, title: true } },
          _count: { select: { updates: true } },
        },
      }),
      prisma.report.count({ where }),
    ]);

    let filtered = reports;
    if (
      nearLat !== null &&
      nearLng !== null &&
      Number.isFinite(nearLat) &&
      Number.isFinite(nearLng)
    ) {
      filtered = reports.filter(
        (r) =>
          haversineDistanceKm(nearLat, nearLng, r.latitude, r.longitude) <= radiusKm
      );
    }

    return NextResponse.json({
      reports: filtered,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error("GET /api/reports error:", err);
    return NextResponse.json(
      { error: "Failed to load reports." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = createReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid report data" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const analysis = await analyzeReport({
      title: input.title,
      description: input.description,
      latitude: input.latitude,
      longitude: input.longitude,
    });

    const chosenCategory = input.category || analysis.suggestedCategory;
    const chosenSeverity = input.severity || analysis.severity;
    const topDup = analysis.potentialDuplicates[0];

    const count = await prisma.report.count();
    let trackingCode = generateTrackingCode(1001 + count);
    const exists = await prisma.report.findUnique({ where: { trackingCode } });
    if (exists) {
      trackingCode = generateTrackingCode();
    }

    const dueAt = new Date(Date.now() + analysis.slaHours * 3600 * 1000);

    const report = await prisma.report.create({
      data: {
        trackingCode,
        title: input.title,
        description: input.description,
        category: chosenCategory,
        severity: chosenSeverity,
        status: "SUBMITTED",
        priorityScore: analysis.priorityScore,
        latitude: input.latitude,
        longitude: input.longitude,
        address: input.address,
        neighborhood: input.neighborhood || null,
        imageUrl: input.imageUrl || null,
        aiSuggestedCategory: analysis.suggestedCategory,
        aiConfidence: analysis.confidence,
        aiSeverityReason: analysis.reasons.join("; "),
        aiEngine: analysis.engine,
        duplicateOfId: topDup && topDup.combinedScore >= 0.6 ? topDup.id : null,
        duplicateScore: topDup && topDup.combinedScore >= 0.6 ? topDup.combinedScore : null,
        slaHours: analysis.slaHours,
        dueAt,
        reporterId: auth.user.id,
      },
      include: {
        reporter: { select: { id: true, name: true } },
        duplicateOf: { select: { id: true, trackingCode: true, title: true } },
      },
    });

    await prisma.reportUpdate.create({
      data: {
        reportId: report.id,
        authorId: auth.user.id,
        type: "AI_TRIAGE",
        toStatus: "SUBMITTED",
        message: `Report submitted (${trackingCode}). AI engine (${analysis.engine}) suggested ${analysis.suggestedCategory.replace("_", " ")} at ${Math.round(
          analysis.confidence * 100
        )}% confidence, priority ${analysis.priorityScore}/100 (${chosenSeverity}).${
          report.duplicateOf
            ? ` Flagged as possible duplicate of ${report.duplicateOf.trackingCode}.`
            : ""
        }`,
      },
    });

    // Notify reporter
    await prisma.notification.create({
      data: {
        userId: auth.user.id,
        reportId: report.id,
        title: `Report received: ${trackingCode}`,
        body: `Your issue "${report.title}" has been logged with ${chosenSeverity} priority (${analysis.slaHours}h target SLA).`,
        type: "STATUS",
      },
    });

    // Notify all active admins
    const admins = await prisma.user.findMany({
      where: { role: "ADMIN", isActive: true },
      select: { id: true },
    });
    if (admins.length > 0) {
      await prisma.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          reportId: report.id,
          title:
            chosenSeverity === "CRITICAL"
              ? `CRITICAL report: ${trackingCode}`
              : `New report: ${trackingCode}`,
          body: `${report.title} — ${report.address} (Priority ${analysis.priorityScore}/100)`,
          type: chosenSeverity === "CRITICAL" ? "ALERT" : "INFO",
        })),
      });
    }

    await logAudit(
      auth.user.id,
      "REPORT_CREATE",
      "Report",
      report.id,
      `${trackingCode} (${chosenCategory}, ${chosenSeverity})`
    );

    return NextResponse.json({ report, analysis }, { status: 201 });
  } catch (err) {
    console.error("POST /api/reports error:", err);
    return NextResponse.json(
      { error: "Failed to submit report." },
      { status: 500 }
    );
  }
}
