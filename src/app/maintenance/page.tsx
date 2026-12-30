"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { CheckCircle2, RefreshCw, Wrench } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { PriorityPill, SeverityBadge, StatusBadge } from "@/components/Badges";
import { formatRelativeTime } from "@/lib/utils";

const LeafletMap = dynamic(() => import("@/components/LeafletMap"), {
  ssr: false,
  loading: () => (
    <div className="h-80 rounded-2xl border border-slate-200 bg-slate-100 flex items-center justify-center text-sm text-slate-500">
      Loading assigned tasks map...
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
  const [showAllForAdmin, setShowAllForAdmin] = useState(false);

  const loadTasks = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const qs =
        user.role === "ADMIN" && showAllForAdmin
          ? "limit=100&sort=priority"
          : "assignedTo=me&limit=100&sort=priority";
      const res = await fetch(`/api/reports?${qs}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setTasks(d.reports ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, showAllForAdmin]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  async function quickStatus(id: string, status: string, note: string) {
    const res = await fetch(`/api/reports/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, note }),
    });
    if (res.ok) loadTasks();
  }

  if (authLoading) {
    return <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-500">Loading...</div>;
  }

  if (!user || (user.role !== "STAFF" && user.role !== "ADMIN")) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="cp-card p-8">
          <Wrench className="h-10 w-10 text-amber-600 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-slate-950">Maintenance Staff Access Required</h1>
          <p className="mt-2 text-sm text-slate-600">
            Sign in with a maintenance crew or administrator account to view assigned field work orders.
          </p>
          <Link href="/login" className="cp-btn-primary mt-6">Sign in</Link>
        </div>
      </div>
    );
  }

  const activeTasks = tasks.filter((t) => !["RESOLVED", "REJECTED"].includes(t.status));
  const inProgress = tasks.filter((t) => t.status === "IN_PROGRESS").length;
  const pendingVerif = tasks.filter((t) => t.status === "PENDING_VERIFICATION").length;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 flex items-center gap-2">
            <Wrench className="h-6 w-6 text-amber-600" />
            Field Maintenance Workspace
          </h1>
          <p className="mt-1 text-sm text-slate-600">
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
          <button onClick={loadTasks} className="cp-btn-secondary">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        <div className="cp-card p-5">
          <div className="text-3xl font-bold text-slate-900">{activeTasks.length}</div>
          <div className="text-xs text-slate-500 mt-1">Active Assigned Tasks</div>
        </div>
        <div className="cp-card p-5">
          <div className="text-3xl font-bold text-amber-600">{inProgress}</div>
          <div className="text-xs text-slate-500 mt-1">Currently In Progress</div>
        </div>
        <div className="cp-card p-5">
          <div className="text-3xl font-bold text-purple-600">{pendingVerif}</div>
          <div className="text-xs text-slate-500 mt-1">Awaiting Verification</div>
        </div>
      </div>

      {/* Map */}
      <LeafletMap reports={tasks} heightClass="h-80" />

      {/* Task List */}
      <div className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Work Order Queue (Sorted by AI Priority)</h2>
        {loading ? (
          <div className="cp-card p-8 text-center text-sm text-slate-500">Loading tasks...</div>
        ) : tasks.length === 0 ? (
          <div className="cp-card p-10 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
            <div className="text-sm font-semibold text-slate-700">No tasks currently assigned</div>
          </div>
        ) : (
          tasks.map((t) => (
            <div
              key={t.id}
              className="cp-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-brand-600">{t.trackingCode}</span>
                  <PriorityPill score={t.priorityScore} />
                  <SeverityBadge severity={t.severity} />
                  <StatusBadge status={t.status} />
                </div>
                <Link
                  href={`/reports/${t.id}`}
                  className="block text-base font-semibold text-slate-900 hover:text-brand-600 transition"
                >
                  {t.title}
                </Link>
                <div className="text-xs text-slate-500">
                  {t.address} · SLA {t.slaHours}h · {formatRelativeTime(t.createdAt)}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {t.status === "ASSIGNED" && (
                  <button
                    onClick={() => quickStatus(t.id, "IN_PROGRESS", "Field crew arrived and started work.")}
                    className="cp-btn-secondary py-2 text-xs"
                  >
                    Start Work
                  </button>
                )}
                <Link href={`/reports/${t.id}`} className="cp-btn-primary py-2 text-xs">
                  Open & Attach Proof
                </Link>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
