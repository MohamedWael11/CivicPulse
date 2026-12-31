"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  User,
  Wrench,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

  function fillDemo(demoEmail: string, demoPassword: string) {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
  }

  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
          Sign in to CivicPulse
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Access your citizen, maintenance, or operations workspace.
        </p>
      </div>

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
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="cp-input pr-10"
                placeholder="••••••••"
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

          <button
            type="submit"
            disabled={submitting}
            className="cp-btn-primary w-full py-2.5"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                Sign in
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
          Seeded Demo Accounts
        </div>
        <div className="grid gap-2">
          <button
            type="button"
            onClick={() => fillDemo("admin@civicpulse.org", "AdminPass123!")}
            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-left text-xs hover:border-brand-300 dark:hover:border-brand-600 transition"
          >
            <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              Admin — Elena Vance
            </span>
            <span className="text-slate-500 dark:text-slate-400 truncate">
              admin@civicpulse.org
            </span>
          </button>
          <button
            type="button"
            onClick={() => fillDemo("marcus@civicpulse.org", "StaffPass123!")}
            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-left text-xs hover:border-brand-300 dark:hover:border-brand-600 transition"
          >
            <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
              <Wrench className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
              Staff — Marcus Reyes
            </span>
            <span className="text-slate-500 dark:text-slate-400 truncate">
              marcus@civicpulse.org
            </span>
          </button>
          <button
            type="button"
            onClick={() => fillDemo("sarah@example.com", "CitizenPass123!")}
            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-left text-xs hover:border-brand-300 dark:hover:border-brand-600 transition"
          >
            <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
              <User className="h-4 w-4 text-brand-600 dark:text-brand-400 shrink-0" />
              Citizen — Sarah Lin
            </span>
            <span className="text-slate-500 dark:text-slate-400 truncate">
              sarah@example.com
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
