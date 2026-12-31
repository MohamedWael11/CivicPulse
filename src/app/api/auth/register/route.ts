import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { registerSchema } from "@/lib/validation";
import { hashPassword, logAudit } from "@/lib/auth";
import { issueRegistrationOtp } from "@/lib/otp";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit(`register:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many registration attempts. Try again in ${rl.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const challenge = await issueRegistrationOtp({
      email,
      name: parsed.data.name,
      phone: parsed.data.phone || null,
      passwordHash: hashPassword(parsed.data.password),
    });

    await logAudit(
      null,
      "REGISTER_OTP_ISSUED",
      "EmailOtp",
      challenge.challengeId,
      `Pending registration ${email}; provider=${challenge.emailDelivery.provider}`
    );

    return NextResponse.json(
      {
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
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Unable to create account right now." },
      { status: 500 }
    );
  }
}
