"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, Wrench } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { PriorityPill, SeverityBadge, StatusBadge } from "@/components/Badges";
import { BrandedLoader, CardListSkeleton, DashboardSkeleton } from "@/components/ui/Loading";
import { formatRelativeTime } from "@/lib/utils";

const LeafletMap = dynamic(() => import("@/components/LeafletMap"), {
  ssr: false,
  loading: () => (
    <div className="h-80 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex items-center justify-center">
      <BrandedLoader label="Loading assigned tasks map..." />
    </div>
  ),
});

interface AssignedReport {
  id: string;
  trackingCode: string;
  title: string;
  category: string;
  severity: string;
  status: string;
  priorityScore: number;
  latitude: number;
  longitude: number;
  address: string;
  createdAt: string;
  slaHours: number;
  assignedTo: { id: string; name: string } | null;
}

export default function MaintenanceDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [tasks, setTasks] = useState<AssignedReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showAllForAdmin, setShowAllForAdmin] = useState(false);

  const loadTasks = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const qs =
        user.role === "ADMIN" && showAllForAdmin
          ? "limit=100&sort=priority"
          : "assignedTo=me&limit=100&sort=priority";
      const res = await fetch(`/api/reports?${qs}`, { cache: "no-store" });
      if (!res.ok) {
        setError("Failed to load assigned tasks.");
        return;
      }
      const d = await res.json();
      setTasks(d.reports ?? []);
    } catch {
      setError("Network error loading tasks.");
    } finally {
      setLoading(false);
    }
  }, [user, showAllForAdmin]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  async function quickStatus(id: string, status: string, note: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/reports/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note }),
      });
      if (res.ok) await loadTasks();
    } finally {
      setBusyId(null);
    }
  }

  if (authLoading) {
    return <DashboardSkeleton />;
  }

  if (!user || (user.role !== "STAFF" && user.role !== "ADMIN")) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="cp-card p-8">
          <Wrench className="h-10 w-10 text-amber-600 dark:text-amber-400 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-slate-950 dark:text-white">
            Maintenance Staff Access Required
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Sign in with a maintenance crew or administrator account to view assigned field work orders.
          </p>
          <Link href="/login" className="cp-btn-primary mt-6">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  const activeTasks = tasks.filter((t) => !["RESOLVED", "REJECTED"].includes(t.status));
  const inProgress = tasks.filter((t) => t.status === "IN_PROGRESS").length;
  const pendingVerif = tasks.filter((t) => t.status === "PENDING_VERIFICATION").length;

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white flex items-center gap-2">
            <Wrench className="h-6 w-6 text-amber-600 dark:text-amber-400" />
            Field Maintenance Workspace
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {user.department || "Field Operations"} · Prioritized work orders assigned to you.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {user.role === "ADMIN" && (
            <button
              onClick={() => setShowAllForAdmin((v) => !v)}
              className="cp-btn-secondary text-xs"
            >
              {showAllForAdmin ? "Showing All Tasks" : "Show All City Tasks"}
            </button>
          )}
          <button onClick={loadTasks} disabled={loading} className="cp-btn-secondary">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            {error}
          </span>
          <button onClick={loadTasks} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="cp-card p-5">
          <div className="text-3xl font-bold text-slate-900 dark:text-white">{activeTasks.length}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Active Assigned Tasks</div>
        </div>
        <div className="cp-card p-5">
          <div className="text-3xl font-bold text-amber-600 dark:text-amber-400">{inProgress}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Currently In Progress</div>
        </div>
        <div className="cp-card p-5">
          <div className="text-3xl font-bold text-purple-600 dark:text-purple-400">{pendingVerif}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Awaiting Verification</div>
        </div>
      </div>

      {/* Map */}
      <LeafletMap reports={tasks} heightClass="h-80" />

      {/* Task List */}
      <div className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Work Order Queue (Sorted by AI Priority)
        </h2>
        {loading ? (
          <CardListSkeleton count={3} />
        ) : tasks.length === 0 ? (
          <div className="cp-card p-10 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
            <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No tasks currently assigned
            </div>
          </div>
        ) : (
          tasks.map((t) => (
            <div
              key={t.id}
              className="cp-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-brand-600 dark:text-brand-400">
                    {t.trackingCode}
                  </span>
                  <PriorityPill score={t.priorityScore} />
                  <SeverityBadge severity={t.severity} />
                  <StatusBadge status={t.status} />
                </div>
                <Link
                  href={`/reports/${t.id}`}
                  className="block text-base font-semibold text-slate-900 dark:text-white hover:text-brand-600 dark:hover:text-brand-400 transition"
                >
                  {t.title}
                </Link>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {t.address} · SLA {t.slaHours}h · {formatRelativeTime(t.createdAt)}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {t.status === "ASSIGNED" && (
                  <button
                    disabled={busyId === t.id}
                    onClick={() => quickStatus(t.id, "IN_PROGRESS", "Field crew arrived and started work.")}
                    className="cp-btn-secondary py-2 text-xs"
                  >
                    {busyId === t.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    Start Work
                  </button>
                )}
                <Link href={`/reports/${t.id}`} className="cp-btn-primary py-2 text-xs">
                  Open &amp; Attach Proof
                </Link>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
