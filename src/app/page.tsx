import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Sparkles,
  Wrench,
  Zap,
} from "lucide-react";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let totalReports = 0;
  let resolvedReports = 0;
  let activeStaff = 0;
  let highPriorityOpen = 0;

  try {
    [totalReports, resolvedReports, activeStaff, highPriorityOpen] =
      await Promise.all([
        prisma.report.count(),
        prisma.report.count({ where: { status: "RESOLVED" } }),
        prisma.user.count({ where: { role: "STAFF", isActive: true } }),
        prisma.report.count({
          where: {
            severity: { in: ["HIGH", "CRITICAL"] },
            status: { notIn: ["RESOLVED", "REJECTED"] },
          },
        }),
      ]);
  } catch {
    // Database may not be initialized on first cold boot
  }

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(79,70,229,0.10),transparent_45%),radial-gradient(circle_at_bottom_left,rgba(16,185,129,0.08),transparent_40%)]"
        />
        <div className="relative mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/60 px-3.5 py-1 text-xs font-semibold text-brand-700 dark:text-brand-300 mb-6">
                <Sparkles className="h-3.5 w-3.5" />
                AI-Powered Civic Infrastructure Operations · Open311 Ready
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-950 dark:text-white leading-[1.08]">
                From street report to{" "}
                <span className="text-brand-600 dark:text-brand-400">
                  verified repair
                </span>
                , without the black hole.
              </h1>
              <p className="mt-6 text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                CivicPulse connects citizens, field maintenance crews, and city
                operations leaders on one real-time platform—combining interactive
                OpenStreetMap reporting, Multi-Agent RAG assistance, AI triage,
                and photo-verified resolution tracking.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <Link href="/report" className="cp-btn-primary px-6 py-3 text-base">
                  Report an Issue
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/map" className="cp-btn-secondary px-6 py-3 text-base">
                  <MapPin className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                  Explore Live Map
                </Link>
                <Link
                  href="/login"
                  className="text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 px-3 py-2 transition"
                >
                  Staff &amp; Admin Sign In →
                </Link>
              </div>
            </div>

            {/* Live stats 2x2 grid */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-4">
              {[
                {
                  label: "Total Incidents Tracked",
                  value: totalReports,
                  tone: "text-slate-900 dark:text-white",
                },
                {
                  label: "Verified Resolutions",
                  value: resolvedReports,
                  tone: "text-emerald-600 dark:text-emerald-400",
                },
                {
                  label: "Urgent Open Tickets",
                  value: highPriorityOpen,
                  tone: "text-rose-600 dark:text-rose-400",
                },
                {
                  label: "Active Field Specialists",
                  value: activeStaff,
                  tone: "text-brand-600 dark:text-brand-400",
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="cp-card p-6 flex flex-col justify-between bg-slate-50/70 dark:bg-slate-800/60"
                >
                  <div className={`text-3xl sm:text-4xl font-bold tabular-nums ${stat.tone}`}>
                    {stat.value}
                  </div>
                  <div className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Three role workflows */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="max-w-2xl mb-10">
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            One closed-loop platform for every civic stakeholder
          </h2>
          <p className="mt-3 text-slate-600 dark:text-slate-300">
            Purpose-built workspaces with Email OTP authentication, strict
            role-based access control, live notifications, and transparent audit trails.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <div className="cp-card p-7 flex flex-col">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 mb-5">
              <Camera className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              For Citizens
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 flex-1">
              Pin exact GPS coordinates, upload photo evidence, get instant AI
              category &amp; duplicate feedback, and track your ticket through every
              status change.
            </p>
            <Link
              href="/register"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700"
            >
              Create citizen account <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="cp-card p-7 flex flex-col">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 mb-5">
              <Wrench className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              For Maintenance Crews
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 flex-1">
              Prioritized work orders mapped on OpenStreetMap. Update job status
              from the field, log technical notes, and upload after-repair proof
              photos.
            </p>
            <Link
              href="/maintenance"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 dark:text-amber-400 hover:text-amber-800"
            >
              Open field workspace <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="cp-card p-7 flex flex-col">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 mb-5">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              For Operations Admins
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 flex-1">
              City-wide analytics, SLA compliance, spatial hotspot clusters,
              staff assignment, role governance, and side-by-side photo
              verification before closing tickets.
            </p>
            <Link
              href="/admin"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800"
            >
              Open command center <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* AI Intelligence Strip */}
      <section className="border-t border-slate-200/80 dark:border-slate-800 bg-slate-900 dark:bg-slate-900/90 text-white">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-16 grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-300 mb-3">
              <Zap className="h-3.5 w-3.5" />
              Built-in Multi-Agent RAG &amp; Triage
            </div>
            <h2 className="text-3xl font-bold tracking-tight">
              Smarter triage on every single submission
            </h2>
            <p className="mt-3 text-slate-300 leading-relaxed">
              Every report is automatically scored for category confidence,
              urgency, SLA target, and spatial/textual duplicates. Plus, our
              6-agent RAG assistant answers questions grounded in real database
              records and municipal SOPs.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              "Auto-categorization across 10 civic domains",
              "Haversine + text similarity duplicate detection",
              "6-Agent RAG Assistant with pgvector retrieval",
              "Spatial hotspot clustering for recurring zones",
            ].map((item) => (
              <div
                key={item}
                className="rounded-xl border border-slate-700/80 bg-slate-800/60 p-4 flex items-start gap-2.5 text-sm text-slate-200"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
