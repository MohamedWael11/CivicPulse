import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireRole } from "@/lib/auth";

export async function DELETE(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireRole(["ADMIN"]);
  if (auth.error) return auth.error;

  const existing = await prisma.knowledgeDocument.findUnique({
    where: { id: context.params.id },
    select: { id: true, slug: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  await prisma.knowledgeDocument.delete({ where: { id: existing.id } });
  await logAudit(
    auth.user.id,
    "KNOWLEDGE_DELETE",
    "KnowledgeDocument",
    existing.id,
    `Deleted ${existing.slug}`
  );

  return NextResponse.json({ ok: true });
}
