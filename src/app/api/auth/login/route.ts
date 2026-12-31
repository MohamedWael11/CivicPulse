import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validation";
import {
  attachSessionCookie,
  createSession,
  logAudit,
  verifyPassword,
} from "@/lib/auth";
import { issueAndSendOtp } from "@/lib/otp";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit(`login:${ip}:${email}`, 12, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many sign-in attempts. Try again in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: "This account has been deactivated. Contact an administrator." },
        { status: 403 }
      );
    }

    // Verified accounts (including seeded demo/test accounts & users who verified on signup)
    // sign in directly without re-prompting for OTP. Unverified accounts must verify email first.
    if (!user.emailVerified) {
      const challenge = await issueAndSendOtp({
        userId: user.id,
        email: user.email,
        recipientName: user.name,
        purpose: "REGISTER",
      });

      await logAudit(
        user.id,
        "OTP_ISSUED_UNVERIFIED_LOGIN",
        "EmailOtp",
        challenge.challengeId,
        `email=${user.email}; provider=${challenge.emailDelivery.provider}`
      );

      return NextResponse.json({
        requiresOtp: true,
        challengeId: challenge.challengeId,
        emailMasked: challenge.emailMasked,
        expiresInSeconds: challenge.expiresInSeconds,
        cooldownSeconds: challenge.cooldownSeconds,
        emailDelivered: challenge.emailDelivery.delivered,
        deliveryProvider: challenge.emailDelivery.provider,
        deliveryMessage: challenge.emailDelivery.delivered
          ? undefined
          : challenge.emailDelivery.reason ||
            "Email delivery is not configured (RESEND_API_KEY missing).",
      });
    }

    const { rawToken, expiresAt } = await createSession(user.id);
    await logAudit(user.id, "USER_LOGIN", "User", user.id, `Login ${user.email}`);

    const res = NextResponse.json({
      requiresOtp: false,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        phone: user.phone,
        isActive: user.isActive,
      },
    });
    attachSessionCookie(res, rawToken, expiresAt);
    return res;
  } catch (err) {
    console.error("Login error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}
