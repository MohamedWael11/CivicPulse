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

export function hashOtpCode(subject: string, code: string): string {
  return crypto
    .createHash("sha256")
    .update(`${getOtpSecret()}:${subject.toLowerCase()}:${code}`)
    .digest("hex");
}

export function verifyOtpHash(
  subject: string,
  code: string,
  storedHash: string
): boolean {
  const candidate = Buffer.from(hashOtpCode(subject, code), "hex");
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

export async function issueRegistrationOtp(params: {
  email: string;
  name: string;
  phone: string | null;
  passwordHash: string;
}): Promise<{
  challengeId: string;
  emailMasked: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
  emailDelivery: EmailSendResult;
}> {
  const email = params.email.toLowerCase();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);
  const code = generateOtpCode();
  const codeHash = hashOtpCode(email, code);

  // Invalidate any previous unconsumed registration OTPs for this email
  await prisma.emailOtp.updateMany({
    where: {
      email,
      purpose: "REGISTER",
      consumedAt: null,
    },
    data: { consumedAt: now },
  });

  const record = await prisma.emailOtp.create({
    data: {
      email,
      purpose: "REGISTER",
      pendingName: params.name,
      pendingPhone: params.phone,
      pendingHash: params.passwordHash,
      codeHash,
      maxAttempts: OTP_MAX_ATTEMPTS,
      expiresAt,
    },
    select: { id: true },
  });

  const emailDelivery = await sendOtpEmail({
    to: email,
    recipientName: params.name,
    code,
    purpose: "REGISTER",
    expiresMinutes: OTP_EXPIRY_MINUTES,
  });

  return {
    challengeId: record.id,
    emailMasked: maskEmail(email),
    expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
    cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    emailDelivery,
  };
}

export async function verifyRegistrationOtpChallenge(params: {
  challengeId: string;
  code: string;
}): Promise<
  | {
      ok: true;
      email: string;
      name: string;
      phone: string | null;
      passwordHash: string;
    }
  | { ok: false; error: string; status: number }
> {
  const otp = await prisma.emailOtp.findUnique({
    where: { id: params.challengeId },
  });

  if (!otp || otp.consumedAt || !otp.pendingName || !otp.pendingHash) {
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

  const valid = verifyOtpHash(otp.email, params.code.trim(), otp.codeHash);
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

  return {
    ok: true,
    email: otp.email,
    name: otp.pendingName,
    phone: otp.pendingPhone,
    passwordHash: otp.pendingHash,
  };
}
