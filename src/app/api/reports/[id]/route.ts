import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit, requireAuth, requireRole } from "@/lib/auth";
import { updateReportSchema } from "@/lib/validation";

export async function GET(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    const canSeeInternal = user?.role === "ADMIN" || user?.role === "STAFF";

    const report = await prisma.report.findUnique({
      where: { id: context.params.id },
      include: {
        reporter: { select: { id: true, name: true, role: true } },
        assignedTo: { select: { id: true, name: true, department: true, email: true } },
        duplicateOf: {
          select: { id: true, trackingCode: true, title: true, status: true },
        },
        duplicates: {
          select: { id: true, trackingCode: true, title: true, status: true, createdAt: true },
        },
        updates: {
          where: canSeeInternal ? undefined : { isInternal: false },
          orderBy: { createdAt: "desc" },
          include: {
            author: { select: { id: true, name: true, role: true, department: true } },
          },
        },
      },
    });

    if (!report) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    return NextResponse.json({ report });
  } catch (err) {
    console.error("GET /api/reports/[id] error:", err);
    return NextResponse.json({ error: "Failed to load report." }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const existing = await prisma.report.findUnique({
      where: { id: context.params.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const body = await req.json();
    const parsed = updateReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const role = auth.user.role;

    if (role === "CITIZEN") {
      return NextResponse.json(
        { error: "Forbidden: citizens cannot modify report workflow status." },
        { status: 403 }
      );
    }

    if (role === "STAFF") {
      if (existing.assignedToId !== auth.user.id) {
        return NextResponse.json(
          { error: "Forbidden: you can only update tasks assigned to you." },
          { status: 403 }
        );
      }
      if (
        input.assignedToId !== undefined ||
        input.priorityScore !== undefined ||
        input.category !== undefined ||
        input.severity !== undefined
      ) {
        return NextResponse.json(
          { error: "Forbidden: only administrators can reassign or reprioritize reports." },
          { status: 403 }
        );
      }
      if (
        input.status &&
        !["IN_PROGRESS", "PENDING_VERIFICATION"].includes(input.status)
      ) {
        return NextResponse.json(
          { error: "Staff can only set status to IN_PROGRESS or PENDING_VERIFICATION." },
          { status: 403 }
        );
      }
    }

    // Validate assignee if admin is assigning
    let newStatus = input.status ?? existing.status;
    if (input.assignedToId && input.assignedToId !== existing.assignedToId) {
      const targetUser = await prisma.user.findUnique({
        where: { id: input.assignedToId },
        select: { id: true, name: true, role: true, isActive: true },
      });
      if (!targetUser || !targetUser.isActive || targetUser.role === "CITIZEN") {
        return NextResponse.json(
          { error: "Assignee must be an active STAFF or ADMIN user." },
          { status: 400 }
        );
      }
      if (existing.status === "SUBMITTED" || existing.status === "TRIAGED") {
        newStatus = input.status ?? "ASSIGNED";
      }
    }

    const isResolving = newStatus === "RESOLVED" && existing.status !== "RESOLVED";

    const updated = await prisma.report.update({
      where: { id: existing.id },
      data: {
        status: newStatus,
        ...(input.severity ? { severity: input.severity } : {}),
        ...(input.category ? { category: input.category } : {}),
        ...(typeof input.priorityScore === "number"
          ? { priorityScore: input.priorityScore }
          : {}),
        ...(input.assignedToId !== undefined
          ? { assignedToId: input.assignedToId }
          : {}),
        ...(input.completionImageUrl !== undefined
          ? { completionImageUrl: input.completionImageUrl }
          : {}),
        ...(isResolving ? { resolvedAt: new Date() } : {}),
      },
      include: {
        reporter: { select: { id: true, name: true } },
        assignedTo: { select: { id: true, name: true, department: true } },
      },
    });

    const timelineMsg =
      input.note ||
      (input.assignedToId && input.assignedToId !== existing.assignedToId
        ? `Assigned report to ${updated.assignedTo?.name || "staff member"}.`
        : newStatus !== existing.status
        ? `Status updated from ${existing.status.replace("_", " ")} to ${newStatus.replace("_", " ")}.`
        : "Report details updated.");

    await prisma.reportUpdate.create({
      data: {
        reportId: updated.id,
        authorId: auth.user.id,
        type:
          newStatus === "RESOLVED"
            ? "VERIFICATION"
            : input.assignedToId && input.assignedToId !== existing.assignedToId
            ? "ASSIGNMENT"
            : input.completionImageUrl
            ? "PHOTO_UPLOAD"
            : "STATUS_CHANGE",
        fromStatus: existing.status,
        toStatus: newStatus,
        message: timelineMsg,
        imageUrl: input.completionImageUrl || null,
      },
    });

    // Notify reporter on meaningful transitions
    if (newStatus !== existing.status) {
      await prisma.notification.create({
        data: {
          userId: updated.reporterId,
          reportId: updated.id,
          title: `Status update: ${updated.trackingCode} → ${newStatus.replace("_", " ")}`,
          body: timelineMsg,
          type: newStatus === "RESOLVED" ? "VERIFICATION" : "STATUS",
        },
      });
    }

    // Notify newly assigned staff member
    if (input.assignedToId && input.assignedToId !== existing.assignedToId) {
      await prisma.notification.create({
        data: {
          userId: input.assignedToId,
          reportId: updated.id,
          title: `New task assigned: ${updated.trackingCode}`,
          body: `${updated.title} (${updated.severity} priority) at ${updated.address}.`,
          type: "ASSIGNMENT",
        },
      });
    }

    // Notify admins when staff submits for verification
    if (newStatus === "PENDING_VERIFICATION" && existing.status !== "PENDING_VERIFICATION") {
      const admins = await prisma.user.findMany({
        where: { role: "ADMIN", isActive: true },
        select: { id: true },
      });
      if (admins.length > 0) {
        await prisma.notification.createMany({
          data: admins.map((a) => ({
            userId: a.id,
            reportId: updated.id,
            title: `Ready for verification: ${updated.trackingCode}`,
            body: `${auth.user.name} submitted completion evidence for "${updated.title}".`,
            type: "VERIFICATION",
          })),
        });
      }
    }

    await logAudit(
      auth.user.id,
      "REPORT_UPDATE",
      "Report",
      updated.id,
      `${existing.status} -> ${newStatus}; assignedTo=${updated.assignedToId ?? "none"}`
    );

    return NextResponse.json({ report: updated });
  } catch (err) {
    console.error("PATCH /api/reports/[id] error:", err);
    return NextResponse.json({ error: "Failed to update report." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireRole(["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const existing = await prisma.report.findUnique({
      where: { id: context.params.id },
      select: { id: true, trackingCode: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    await prisma.report.delete({ where: { id: existing.id } });
    await logAudit(
      auth.user.id,
      "REPORT_DELETE",
      "Report",
      existing.id,
      `Deleted ${existing.trackingCode}`
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/reports/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete report." }, { status: 500 });
  }
}
