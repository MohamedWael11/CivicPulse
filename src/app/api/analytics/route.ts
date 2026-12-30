import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { detectHotspots } from "@/lib/ai";

export async function GET() {
  const auth = await requireRole(["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const [reports, staffUsers] = await Promise.all([
      prisma.report.findMany({
        select: {
          id: true,
          status: true,
          category: true,
          severity: true,
          priorityScore: true,
          latitude: true,
          longitude: true,
          neighborhood: true,
          slaHours: true,
          createdAt: true,
          resolvedAt: true,
          assignedToId: true,
          duplicateOfId: true,
        },
      }),
      prisma.user.findMany({
        where: { role: "STAFF", isActive: true },
        select: {
          id: true,
          name: true,
          department: true,
          assignedIssues: {
            select: { status: true },
          },
        },
      }),
    ]);

    const total = reports.length;
    const resolved = reports.filter((r) => r.status === "RESOLVED").length;
    const open = reports.filter(
      (r) => !["RESOLVED", "REJECTED"].includes(r.status)
    ).length;
    const criticalOpen = reports.filter(
      (r) =>
        r.severity === "CRITICAL" && !["RESOLVED", "REJECTED"].includes(r.status)
    ).length;
    const pendingVerification = reports.filter(
      (r) => r.status === "PENDING_VERIFICATION"
    ).length;
    const flaggedDuplicates = reports.filter((r) => Boolean(r.duplicateOfId)).length;

    // Average resolution time in hours
    const resolvedWithTime = reports.filter((r) => r.resolvedAt);
    const avgResolutionHours =
      resolvedWithTime.length > 0
        ? Number(
            (
              resolvedWithTime.reduce((sum, r) => {
                const diff =
                  new Date(r.resolvedAt!).getTime() -
                  new Date(r.createdAt).getTime();
                return sum + Math.max(0.1, diff / 3600000);
              }, 0) / resolvedWithTime.length
            ).toFixed(1)
          )
        : 0;

    // SLA compliance
    const withinSla = resolvedWithTime.filter((r) => {
      const hours =
        (new Date(r.resolvedAt!).getTime() - new Date(r.createdAt).getTime()) /
        3600000;
      return hours <= r.slaHours;
    }).length;
    const slaComplianceRate =
      resolvedWithTime.length > 0
        ? Math.round((withinSla / resolvedWithTime.length) * 100)
        : 100;

    // Groupings
    const byCategoryMap = new Map<string, number>();
    const byStatusMap = new Map<string, number>();
    const bySeverityMap = new Map<string, number>();

    for (const r of reports) {
      byCategoryMap.set(r.category, (byCategoryMap.get(r.category) ?? 0) + 1);
      byStatusMap.set(r.status, (byStatusMap.get(r.status) ?? 0) + 1);
      bySeverityMap.set(r.severity, (bySeverityMap.get(r.severity) ?? 0) + 1);
    }

    const byCategory = Array.from(byCategoryMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const byStatus = Array.from(byStatusMap.entries()).map(([name, count]) => ({
      name,
      count,
    }));

    const bySeverity = ["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((name) => ({
      name,
      count: bySeverityMap.get(name) ?? 0,
    }));

    // 7-day trend
    const trend: { day: string; created: number; resolved: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const next = new Date(d);
      next.setDate(next.getDate() + 1);
      const label = d.toLocaleDateString("en-US", { weekday: "short" });

      trend.push({
        day: label,
        created: reports.filter((r) => {
          const t = new Date(r.createdAt).getTime();
          return t >= d.getTime() && t < next.getTime();
        }).length,
        resolved: reports.filter((r) => {
          if (!r.resolvedAt) return false;
          const t = new Date(r.resolvedAt).getTime();
          return t >= d.getTime() && t < next.getTime();
        }).length,
      });
    }

    const staffWorkload = staffUsers.map((s) => ({
      id: s.id,
      name: s.name,
      department: s.department || "General",
      active: s.assignedIssues.filter(
        (i) => !["RESOLVED", "REJECTED"].includes(i.status)
      ).length,
      resolved: s.assignedIssues.filter((i) => i.status === "RESOLVED").length,
    }));

    const hotspots = detectHotspots(reports);

    return NextResponse.json({
      kpis: {
        total,
        open,
        resolved,
        criticalOpen,
        pendingVerification,
        flaggedDuplicates,
        resolutionRate: total > 0 ? Math.round((resolved / total) * 100) : 0,
        avgResolutionHours,
        slaComplianceRate,
      },
      byCategory,
      byStatus,
      bySeverity,
      trend,
      staffWorkload,
      hotspots,
    });
  } catch (err) {
    console.error("GET /api/analytics error:", err);
    return NextResponse.json(
      { error: "Failed to compute analytics." },
      { status: 500 }
    );
  }
}
