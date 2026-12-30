import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireRole(["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const roleFilter = req.nextUrl.searchParams.get("role") || undefined;

    const users = await prisma.user.findMany({
      where: roleFilter ? { role: roleFilter } : undefined,
      orderBy: [{ role: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
        phone: true,
        isActive: true,
        createdAt: true,
        assignedIssues: {
          select: { status: true },
        },
        _count: {
          select: { reportedIssues: true },
        },
      },
    });

    const formatted = users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      department: u.department,
      phone: u.phone,
      isActive: u.isActive,
      createdAt: u.createdAt,
      reportsSubmitted: u._count.reportedIssues,
      activeTasks: u.assignedIssues.filter(
        (i) => !["RESOLVED", "REJECTED"].includes(i.status)
      ).length,
      resolvedTasks: u.assignedIssues.filter((i) => i.status === "RESOLVED").length,
    }));

    return NextResponse.json({ users: formatted });
  } catch (err) {
    console.error("GET /api/users error:", err);
    return NextResponse.json({ error: "Failed to load users." }, { status: 500 });
  }
}
