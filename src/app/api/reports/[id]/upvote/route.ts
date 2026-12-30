import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export async function POST(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const updated = await prisma.report.update({
      where: { id: context.params.id },
      data: {
        upvotes: { increment: 1 },
        priorityScore: { increment: 0 },
      },
      select: { id: true, upvotes: true, priorityScore: true },
    });

    // Nudge priority slightly for community consensus (capped at 99)
    const nextPriority = Math.min(99, updated.priorityScore + (updated.upvotes % 5 === 0 ? 2 : 0));
    if (nextPriority !== updated.priorityScore) {
      await prisma.report.update({
        where: { id: updated.id },
        data: { priorityScore: nextPriority },
      });
    }

    return NextResponse.json({ upvotes: updated.upvotes, priorityScore: nextPriority });
  } catch (err) {
    console.error("POST /api/reports/[id]/upvote error:", err);
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }
}
