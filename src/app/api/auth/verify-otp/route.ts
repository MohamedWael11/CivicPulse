import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyOtpSchema } from "@/lib/validation";
import {
  attachSessionCookie,
  createSession,
  logAudit,
} from "@/lib/auth";
import { verifyRegistrationOtpChallenge } from "@/lib/otp";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = verifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid verification code." },
        { status: 400 }
      );
    }

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit(`verify-otp:${ip}:${parsed.data.challengeId}`, 12, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many verification attempts. Try again in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const verification = await verifyRegistrationOtpChallenge({
      challengeId: parsed.data.challengeId,
      code: parsed.data.code,
    });

    if (!verification.ok) {
      return NextResponse.json(
        { error: verification.error },
        { status: verification.status }
      );
    }

    const already = await prisma.user.findUnique({
      where: { email: verification.email },
      select: { id: true },
    });
    if (already) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const user = await prisma.user.create({
      data: {
        name: verification.name,
        email: verification.email,
        phone: verification.phone,
        passwordHash: verification.passwordHash,
        role: "CITIZEN",
        emailVerified: true,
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

    const { rawToken, expiresAt } = await createSession(user.id);
    await logAudit(
      user.id,
      "USER_REGISTER_VERIFIED",
      "User",
      user.id,
      `Verified & created ${user.email}`
    );

    const res = NextResponse.json({ user });
    attachSessionCookie(res, rawToken, expiresAt);
    return res;
  } catch (err) {
    console.error("Verify OTP error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Unable to verify code right now." },
      { status: 500 }
    );
  }
}
