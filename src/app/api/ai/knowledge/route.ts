import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { ensureDefaultKnowledgeSeeded } from "@/lib/rag/default-knowledge";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  await ensureDefaultKnowledgeSeeded();

  const allowedVisibilities =
    auth.user.role === "ADMIN"
      ? ["PUBLIC", "STAFF_ONLY", "ADMIN_ONLY"]
      : auth.user.role === "STAFF"
      ? ["PUBLIC", "STAFF_ONLY"]
      : ["PUBLIC"];

  const documents = await prisma.knowledgeDocument.findMany({
    where: { visibility: { in: allowedVisibilities } },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      category: true,
      sourceType: true,
      visibility: true,
      version: true,
      updatedAt: true,
      _count: { select: { chunks: true } },
    },
  });

  return NextResponse.json({ documents });
}
