import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resendOtpSchema } from "@/lib/validation";
import { logAudit } from "@/lib/auth";
import {
  issueAndSendOtp,
  OTP_RESEND_COOLDOWN_SECONDS,
} from "@/lib/otp";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = resendOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid resend request." },
        { status: 400 }
      );
    }

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit(`resend-otp:${ip}:${parsed.data.challengeId}`, 6, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Please wait ${rl.retryAfterSec}s before requesting another code.` },
        { status: 429 }
      );
    }

    const prev = await prisma.emailOtp.findUnique({
      where: { id: parsed.data.challengeId },
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true } },
      },
    });

    if (!prev || !prev.user.isActive) {
      return NextResponse.json(
        { error: "Verification session expired. Please sign in again." },
        { status: 400 }
      );
    }

    const elapsedSec = Math.floor((Date.now() - prev.createdAt.getTime()) / 1000);
    if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
      const waitSec = OTP_RESEND_COOLDOWN_SECONDS - elapsedSec;
      return NextResponse.json(
        { error: `Please wait ${waitSec}s before requesting a new code.` },
        { status: 429 }
      );
    }

    const challenge = await issueAndSendOtp({
      userId: prev.user.id,
      email: prev.user.email,
      recipientName: prev.user.name,
      purpose: prev.purpose === "REGISTER" ? "REGISTER" : "LOGIN",
    });

    await logAudit(
      prev.user.id,
      "OTP_RESENT",
      "EmailOtp",
      challenge.challengeId,
      `purpose=${prev.purpose}; provider=${challenge.emailDelivery.provider}`
    );

    return NextResponse.json({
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
  } catch (err) {
    console.error("Resend OTP error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Unable to resend verification code right now." },
      { status: 500 }
    );
  }
}
