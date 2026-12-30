import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit, requireRole } from "@/lib/auth";
import { updateUserSchema } from "@/lib/validation";

export async function PATCH(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireRole(["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid user update" },
        { status: 400 }
      );
    }

    if (
      context.params.id === auth.user.id &&
      (parsed.data.isActive === false || (parsed.data.role && parsed.data.role !== "ADMIN"))
    ) {
      return NextResponse.json(
        { error: "Cannot deactivate or demote your own administrator account." },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: context.params.id },
      data: {
        ...(parsed.data.role ? { role: parsed.data.role } : {}),
        ...(parsed.data.department !== undefined
          ? { department: parsed.data.department }
          : {}),
        ...(parsed.data.isActive !== undefined
          ? { isActive: parsed.data.isActive }
          : {}),
        ...(parsed.data.phone !== undefined ? { phone: parsed.data.phone } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
        phone: true,
        isActive: true,
      },
    });

    await logAudit(
      auth.user.id,
      "USER_UPDATE",
      "User",
      updated.id,
      `role=${updated.role}; active=${updated.isActive}; dept=${updated.department ?? ""}`
    );

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("PATCH /api/users/[id] error:", err);
    return NextResponse.json({ error: "Failed to update user." }, { status: 500 });
  }
}
