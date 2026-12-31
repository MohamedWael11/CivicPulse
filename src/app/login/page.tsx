"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Loader2,
  ShieldCheck,
  User,
  Wrench,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { OtpVerificationCard } from "@/components/OtpVerificationCard";

interface OtpChallengeState {
  challengeId: string;
  emailMasked: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
  emailDelivered: boolean;
  deliveryMessage?: string;
}

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [otpChallenge, setOtpChallenge] = useState<OtpChallengeState | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }
      if (data.requiresOtp) {
        setOtpChallenge({
          challengeId: data.challengeId,
          emailMasked: data.emailMasked,
          expiresInSeconds: data.expiresInSeconds,
          cooldownSeconds: data.cooldownSeconds,
          emailDelivered: Boolean(data.emailDelivered),
          deliveryMessage: data.deliveryMessage,
        });
        return;
      }
      await refreshUser();
      const role = data.user?.role;
      if (role === "ADMIN") router.push("/admin");
      else if (role === "STAFF") router.push("/maintenance");
      else router.push("/citizen");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOtpSuccess(role: string) {
    await refreshUser();
    if (role === "ADMIN") router.push("/admin");
    else if (role === "STAFF") router.push("/maintenance");
    else router.push("/citizen");
  }

  function fillDemo(demoEmail: string, demoPassword: string) {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-16">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
          Sign in to CivicPulse
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          {otpChallenge
            ? "Complete email OTP verification to open your workspace."
            : "Access your citizen, maintenance, or operations workspace."}
        </p>
      </div>

      {otpChallenge ? (
        <OtpVerificationCard
          challengeId={otpChallenge.challengeId}
          emailMasked={otpChallenge.emailMasked}
          expiresInSeconds={otpChallenge.expiresInSeconds}
          cooldownSeconds={otpChallenge.cooldownSeconds}
          emailDelivered={otpChallenge.emailDelivered}
          deliveryMessage={otpChallenge.deliveryMessage}
          purpose="LOGIN"
          onSuccess={handleOtpSuccess}
          onChangeEmail={() => {
            setOtpChallenge(null);
            setError(null);
          }}
        />
      ) : (
        <>
          <div className="cp-card p-7">
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="cp-input"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="cp-input"
                  placeholder="••••••••"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="cp-btn-primary w-full py-2.5"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending verification code...
                  </>
                ) : (
                  <>
                    Continue with Email OTP
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <p className="mt-5 text-center text-sm text-slate-600 dark:text-slate-400">
              New to CivicPulse?{" "}
              <Link
                href="/register"
                className="font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700"
              >
                Create citizen account
              </Link>
            </p>
          </div>

          {/* Demo accounts panel */}
          <div className="mt-6 cp-card p-5 bg-slate-50/60 dark:bg-slate-900/70">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              Seeded Local Demo Accounts
            </div>
            <div className="grid gap-2">
              <button
                type="button"
                onClick={() => fillDemo("admin@civicpulse.org", "AdminPass123!")}
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-left text-xs hover:border-brand-300 dark:hover:border-brand-600 transition"
              >
                <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Admin — Elena Vance
                </span>
                <span className="text-slate-500 dark:text-slate-400">admin@civicpulse.org</span>
              </button>
              <button
                type="button"
                onClick={() => fillDemo("marcus@civicpulse.org", "StaffPass123!")}
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-left text-xs hover:border-brand-300 dark:hover:border-brand-600 transition"
              >
                <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                  <Wrench className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  Staff — Marcus Reyes
                </span>
                <span className="text-slate-500 dark:text-slate-400">marcus@civicpulse.org</span>
              </button>
              <button
                type="button"
                onClick={() => fillDemo("sarah@example.com", "CitizenPass123!")}
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-left text-xs hover:border-brand-300 dark:hover:border-brand-600 transition"
              >
                <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                  <User className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                  Citizen — Sarah Lin
                </span>
                <span className="text-slate-500 dark:text-slate-400">sarah@example.com</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
