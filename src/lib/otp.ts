import crypto from "node:crypto";
import { prisma } from "./prisma";
import { sendOtpEmail, type EmailSendResult } from "./email";

export const OTP_EXPIRY_MINUTES = 5;
export const OTP_EXPIRY_MS = OTP_EXPIRY_MINUTES * 60 * 1000;
export const OTP_RESEND_COOLDOWN_SECONDS = 45;
export const OTP_MAX_ATTEMPTS = 5;

function getOtpSecret(): string {
  return (
    process.env.OTP_SECRET ||
    process.env.SESSION_SECRET ||
    "civicpulse-dev-otp-secret"
  );
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtpCode(userId: string, code: string): string {
  return crypto
    .createHash("sha256")
    .update(`${getOtpSecret()}:${userId}:${code}`)
    .digest("hex");
}

export function verifyOtpHash(
  userId: string,
  code: string,
  storedHash: string
): boolean {
  const candidate = Buffer.from(hashOtpCode(userId, code), "hex");
  const expected = Buffer.from(storedHash, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}${"*".repeat(Math.max(2, local.length - prefix.length))}@${domain}`;
}

export async function issueAndSendOtp(params: {
  userId: string;
  email: string;
  recipientName: string;
  purpose: "LOGIN" | "REGISTER";
}): Promise<{
  challengeId: string;
  emailMasked: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
  emailDelivery: EmailSendResult;
}> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);
  const code = generateOtpCode();
  const codeHash = hashOtpCode(params.userId, code);

  // Invalidate any previous unconsumed OTPs for this user & purpose
  await prisma.emailOtp.updateMany({
    where: {
      userId: params.userId,
      purpose: params.purpose,
      consumedAt: null,
    },
    data: { consumedAt: now },
  });

  const record = await prisma.emailOtp.create({
    data: {
      userId: params.userId,
      email: params.email.toLowerCase(),
      purpose: params.purpose,
      codeHash,
      maxAttempts: OTP_MAX_ATTEMPTS,
      expiresAt,
    },
    select: { id: true },
  });

  const emailDelivery = await sendOtpEmail({
    to: params.email,
    recipientName: params.recipientName,
    code,
    purpose: params.purpose,
    expiresMinutes: OTP_EXPIRY_MINUTES,
  });

  return {
    challengeId: record.id,
    emailMasked: maskEmail(params.email),
    expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
    cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    emailDelivery,
  };
}

export async function verifyOtpChallenge(params: {
  challengeId: string;
  code: string;
}): Promise<
  | { ok: true; userId: string; purpose: string }
  | { ok: false; error: string; status: number }
> {
  const otp = await prisma.emailOtp.findUnique({
    where: { id: params.challengeId },
  });

  if (!otp || otp.consumedAt) {
    return {
      ok: false,
      error: "Verification code is invalid or has already been used.",
      status: 400,
    };
  }

  if (otp.expiresAt.getTime() < Date.now()) {
    await prisma.emailOtp
      .update({ where: { id: otp.id }, data: { consumedAt: new Date() } })
      .catch(() => {});
    return {
      ok: false,
      error: "Verification code has expired. Please request a new code.",
      status: 400,
    };
  }

  if (otp.attempts >= otp.maxAttempts) {
    await prisma.emailOtp
      .update({ where: { id: otp.id }, data: { consumedAt: new Date() } })
      .catch(() => {});
    return {
      ok: false,
      error: "Too many failed verification attempts. Please request a new code.",
      status: 429,
    };
  }

  const valid = verifyOtpHash(otp.userId, params.code.trim(), otp.codeHash);
  if (!valid) {
    const nextAttempts = otp.attempts + 1;
    await prisma.emailOtp.update({
      where: { id: otp.id },
      data: {
        attempts: nextAttempts,
        ...(nextAttempts >= otp.maxAttempts ? { consumedAt: new Date() } : {}),
      },
    });
    const remaining = Math.max(0, otp.maxAttempts - nextAttempts);
    return {
      ok: false,
      error:
        remaining > 0
          ? `Invalid verification code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
          : "Too many failed attempts. Please request a new verification code.",
      status: remaining > 0 ? 401 : 429,
    };
  }

  await prisma.emailOtp.update({
    where: { id: otp.id },
    data: { consumedAt: new Date() },
  });

  return { ok: true, userId: otp.userId, purpose: otp.purpose };
}
