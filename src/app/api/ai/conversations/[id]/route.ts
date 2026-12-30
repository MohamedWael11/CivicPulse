import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export async function GET(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const conversation = await prisma.aIConversation.findFirst({
    where: {
      id: context.params.id,
      userId: auth.user.id,
    },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!conversation) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  return NextResponse.json({ conversation });
}
