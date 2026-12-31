import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyOtpSchema } from "@/lib/validation";
import {
  attachSessionCookie,
  createSession,
  logAudit,
} from "@/lib/auth";
import { verifyOtpChallenge } from "@/lib/otp";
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

    const verification = await verifyOtpChallenge({
      challengeId: parsed.data.challengeId,
      code: parsed.data.code,
    });

    if (!verification.ok) {
      return NextResponse.json(
        { error: verification.error },
        { status: verification.status }
      );
    }

    const user = await prisma.user.update({
      where: { id: verification.userId },
      data: { emailVerified: true },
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

    if (!user.isActive) {
      return NextResponse.json(
        { error: "This account has been deactivated. Contact an administrator." },
        { status: 403 }
      );
    }

    const { rawToken, expiresAt } = await createSession(user.id);
    await logAudit(
      user.id,
      "USER_LOGIN_OTP_VERIFIED",
      "User",
      user.id,
      `Verified ${verification.purpose} OTP for ${user.email}`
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
