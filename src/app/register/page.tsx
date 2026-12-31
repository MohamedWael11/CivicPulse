"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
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

export default function RegisterPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [otpChallenge, setOtpChallenge] = useState<OtpChallengeState | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone: phone || undefined, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed.");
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
      router.push("/citizen");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOtpSuccess() {
    await refreshUser();
    router.push("/citizen");
  }

  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
          Create your Citizen Account
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          {otpChallenge
            ? "Verify your email address with the 6-digit code to complete registration."
            : "Report infrastructure issues and receive real-time resolution updates."}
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
          purpose="REGISTER"
          onSuccess={handleOtpSuccess}
          onChangeEmail={() => {
            setOtpChallenge(null);
            setError(null);
          }}
        />
      ) : (
        <div className="cp-card p-6 sm:p-7">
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
                htmlFor="name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Full name
              </label>
              <input
                id="name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="cp-input"
                placeholder="Alex Morgan"
              />
            </div>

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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="cp-input"
                placeholder="alex@example.com"
              />
            </div>

            <div>
              <label
                htmlFor="phone"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Phone{" "}
                <span className="text-slate-400 dark:text-slate-500 font-normal">
                  (optional)
                </span>
              </label>
              <input
                id="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="cp-input"
                placeholder="+1-555-0199"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Password{" "}
                <span className="text-slate-400 dark:text-slate-500 font-normal">
                  (min 8 chars)
                </span>
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="cp-input pr-10"
                  placeholder="Create a strong password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Confirm password
              </label>
              <input
                id="confirmPassword"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="cp-input"
                placeholder="Re-enter your password"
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
                  Create account &amp; Verify Email
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-600 dark:text-slate-400">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700"
            >
              Sign in
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
