import { NextRequest, NextResponse } from "next/server";
import { logAudit, requireRole } from "@/lib/auth";
import { ingestKnowledgeSchema } from "@/lib/validation";
import { ingestKnowledgeDocument } from "@/lib/rag/vector-store";

export async function POST(req: NextRequest) {
  const auth = await requireRole(["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = ingestKnowledgeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid knowledge document" },
        { status: 400 }
      );
    }

    const result = await ingestKnowledgeDocument({
      ...parsed.data,
      createdById: auth.user.id,
    });

    await logAudit(
      auth.user.id,
      "KNOWLEDGE_INGEST",
      "KnowledgeDocument",
      result.documentId,
      `${result.slug} (${result.status}, ${result.chunksStored} chunks)`
    );

    return NextResponse.json(result, {
      status: result.status === "created" ? 201 : 200,
    });
  } catch (err) {
    console.error("POST /api/ai/knowledge/ingest error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Failed to ingest knowledge document." },
      { status: 500 }
    );
  }
}
