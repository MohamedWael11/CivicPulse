"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

interface OtpVerificationCardProps {
  challengeId: string;
  emailMasked: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
  emailDelivered: boolean;
  deliveryMessage?: string;
  purpose: "LOGIN" | "REGISTER";
  onSuccess: (role: string) => Promise<void> | void;
  onChangeEmail: () => void;
}

export function OtpVerificationCard({
  challengeId: initialChallengeId,
  emailMasked,
  expiresInSeconds,
  cooldownSeconds: initialCooldown,
  emailDelivered: initialDelivered,
  deliveryMessage: initialDeliveryMsg,
  purpose,
  onSuccess,
  onChangeEmail,
}: OtpVerificationCardProps) {
  const [challengeId, setChallengeId] = useState(initialChallengeId);
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [emailDelivered, setEmailDelivered] = useState(initialDelivered);
  const [deliveryMessage, setDeliveryMessage] = useState(initialDeliveryMsg);
  const [cooldown, setCooldown] = useState(initialCooldown);
  const [expiryLeft, setExpiryLeft] = useState(expiresInSeconds);

  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    inputsRef.current[0]?.focus();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCooldown((c) => (c > 0 ? c - 1 : 0));
      setExpiryLeft((e) => (e > 0 ? e - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  function formatSeconds(sec: number) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function handleDigitChange(index: number, raw: string) {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }

    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split("");
      setDigits((prev) => {
        const next = [...prev];
        for (let i = 0; i < 6; i++) {
          next[i] = chars[i] || "";
        }
        return next;
      });
      const focusIdx = Math.min(5, chars.length - 1);
      inputsRef.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = clean;
      return next;
    });
    if (index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const chars = pasted.split("");
    setDigits([
      chars[0] || "",
      chars[1] || "",
      chars[2] || "",
      chars[3] || "",
      chars[4] || "",
      chars[5] || "",
    ]);
    inputsRef.current[Math.min(5, chars.length - 1)]?.focus();
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    const code = digits.join("");
    if (code.length !== 6) {
      setError("Please enter all 6 digits of your verification code.");
      return;
    }
    setError(null);
    setInfo(null);
    setVerifying(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId, code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Verification failed.");
        return;
      }
      setInfo("Code verified! Redirecting to your workspace...");
      await onSuccess(data.user?.role || "CITIZEN");
    } catch {
      setError("Network error while verifying code. Please try again.");
    } finally {
      setVerifying(false);
    }
  }

  async function handleResend() {
    if (cooldown > 0 || resending) return;
    setError(null);
    setInfo(null);
    setResending(true);
    try {
      const res = await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to resend code.");
        return;
      }
      setChallengeId(data.challengeId);
      setCooldown(data.cooldownSeconds ?? 45);
      setExpiryLeft(data.expiresInSeconds ?? 300);
      setEmailDelivered(Boolean(data.emailDelivered));
      setDeliveryMessage(data.deliveryMessage);
      setDigits(["", "", "", "", "", ""]);
      inputsRef.current[0]?.focus();
      setInfo(
        data.emailDelivered
          ? `A fresh 6-digit code was sent to ${data.emailMasked}.`
          : "A fresh verification code was generated."
      );
    } catch {
      setError("Network error while requesting a new code.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="cp-card p-7 sm:p-8 space-y-6">
      <div className="flex items-start gap-3">
        <div className="h-11 w-11 rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
          <MailCheck className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-950 dark:text-white">
            {purpose === "REGISTER" ? "Verify your email" : "Two-step email verification"}
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Enter the 6-digit one-time code sent to{" "}
            <strong className="text-slate-900 dark:text-slate-200">{emailMasked}</strong>.
            Expires in{" "}
            <span className="font-mono font-semibold text-brand-600 dark:text-brand-400">
              {formatSeconds(expiryLeft)}
            </span>
            .
          </p>
        </div>
      </div>

      {!emailDelivered && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300 leading-relaxed"
        >
          <strong>Email provider notice:</strong>{" "}
          {deliveryMessage ||
            "RESEND_API_KEY is not configured on this server, so the OTP email could not be delivered."}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {info && (
        <div className="flex items-start gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{info}</span>
        </div>
      )}

      <form onSubmit={handleVerify} className="space-y-5">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5 text-center">
            6-Digit Verification Code
          </label>
          <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
            {digits.map((d, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputsRef.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete={idx === 0 ? "one-time-code" : "off"}
                maxLength={6}
                aria-label={`Verification digit ${idx + 1}`}
                value={d}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                className="h-12 sm:h-14 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-center text-lg sm:text-xl font-bold font-mono text-slate-900 dark:text-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none transition"
              />
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={verifying || digits.join("").length !== 6 || expiryLeft === 0}
          className="cp-btn-primary w-full py-2.5"
        >
          {verifying ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Verifying code...
            </>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4" />
              Verify &amp; Continue
            </>
          )}
        </button>
      </form>

      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={onChangeEmail}
          className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Change email
        </button>

        <button
          type="button"
          disabled={cooldown > 0 || resending}
          onClick={handleResend}
          className="inline-flex items-center gap-1.5 font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 disabled:text-slate-400 dark:disabled:text-slate-600 transition"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
          {cooldown > 0 ? `Resend in ${cooldown}s` : resending ? "Sending..." : "Resend code"}
        </button>
      </div>
    </div>
  );
}
