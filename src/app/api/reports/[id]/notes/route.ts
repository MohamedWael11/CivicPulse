import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { createNoteSchema } from "@/lib/validation";

export async function POST(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const report = await prisma.report.findUnique({
      where: { id: context.params.id },
      select: { id: true, trackingCode: true, reporterId: true, assignedToId: true },
    });
    if (!report) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const body = await req.json();
    const parsed = createNoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid note" },
        { status: 400 }
      );
    }

    const canMarkInternal = auth.user.role === "ADMIN" || auth.user.role === "STAFF";
    const isInternal = canMarkInternal ? parsed.data.isInternal : false;

    const note = await prisma.reportUpdate.create({
      data: {
        reportId: report.id,
        authorId: auth.user.id,
        type: parsed.data.imageUrl ? "PHOTO_UPLOAD" : "NOTE",
        message: parsed.data.message,
        imageUrl: parsed.data.imageUrl || null,
        isInternal,
      },
      include: {
        author: { select: { id: true, name: true, role: true, department: true } },
      },
    });

    if (!isInternal && auth.user.id !== report.reporterId) {
      await prisma.notification.create({
        data: {
          userId: report.reporterId,
          reportId: report.id,
          title: `New update on ${report.trackingCode}`,
          body: parsed.data.message.slice(0, 140),
          type: "INFO",
        },
      });
    }

    return NextResponse.json({ note }, { status: 201 });
  } catch (err) {
    console.error("POST /api/reports/[id]/notes error:", err);
    return NextResponse.json({ error: "Failed to add note." }, { status: 500 });
  }
}
