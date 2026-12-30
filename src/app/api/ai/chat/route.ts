import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { aiChatSchema } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";
import { ensureDefaultKnowledgeSeeded } from "@/lib/rag/default-knowledge";
import { runMultiAgentRag } from "@/lib/agents/coordinator";

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const rl = checkRateLimit(`ai-chat:${auth.user.id}`, 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = aiChatSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid chat request" },
        { status: 400 }
      );
    }

    await ensureDefaultKnowledgeSeeded();

    const result = await runMultiAgentRag({
      question: parsed.data.question,
      ctx: {
        userId: auth.user.id,
        userRole: auth.user.role,
        userName: auth.user.name,
        conversationId: parsed.data.conversationId,
      },
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/ai/chat error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Multi-Agent RAG assistant failed to process your request." },
      { status: 500 }
    );
  }
}
