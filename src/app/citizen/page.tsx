"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Bell, CheckCheck, MapPin, PlusCircle, RefreshCw } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { CategoryLabel, PriorityPill, SeverityBadge, StatusBadge } from "@/components/Badges";
import { CardListSkeleton, DashboardSkeleton } from "@/components/ui/Loading";
import { formatRelativeTime } from "@/lib/utils";

interface ReportItem {
  id: string;
  trackingCode: string;
  title: string;
  category: string;
  severity: string;
  status: string;
  priorityScore: number;
  address: string;
  createdAt: string;
  assignedTo: { name: string; department: string | null } | null;
}

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type: string;
  isRead: boolean;
  createdAt: string;
  report: { id: string; trackingCode: string; status: string } | null;
}

export default function CitizenDashboardPage() {
  const { user, loading: authLoading, refreshUnread } = useAuth();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [repRes, notifRes] = await Promise.all([
        fetch("/api/reports?mine=true&limit=100", { cache: "no-store" }),
        fetch("/api/notifications", { cache: "no-store" }),
      ]);
      if (repRes.ok) {
        const d = await repRes.json();
        setReports(d.reports ?? []);
      } else {
        setError("Could not load your reports.");
      }
      if (notifRes.ok) {
        const n = await notifRes.json();
        setNotifications(n.notifications ?? []);
      }
    } catch {
      setError("Network error loading dashboard.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    refreshUnread();
  }

  if (authLoading) {
    return <DashboardSkeleton />;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="cp-card p-8">
          <h1 className="text-xl font-bold text-slate-950 dark:text-white">
            Sign in to view your dashboard
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Track submitted reports and receive live status notifications.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/login" className="cp-btn-primary">
              Sign in
            </Link>
            <Link href="/register" className="cp-btn-secondary">
              Register
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const filtered =
    statusFilter === "ALL" ? reports : reports.filter((r) => r.status === statusFilter);
  const openCount = reports.filter((r) => !["RESOLVED", "REJECTED"].includes(r.status)).length;
  const resolvedCount = reports.filter((r) => r.status === "RESOLVED").length;
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            Welcome back, {user.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track your infrastructure submissions and real-time resolution updates.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={loadData} disabled={loading} className="cp-btn-secondary">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link href="/report" className="cp-btn-primary">
            <PlusCircle className="h-4 w-4" />
            New Report
          </Link>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            {error}
          </span>
          <button onClick={loadData} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Submitted Reports",
            value: reports.length,
            tone: "text-slate-900 dark:text-white",
          },
          {
            label: "Active / In Progress",
            value: openCount,
            tone: "text-brand-600 dark:text-brand-400",
          },
          {
            label: "Verified Resolved",
            value: resolvedCount,
            tone: "text-emerald-600 dark:text-emerald-400",
          },
          {
            label: "Unread Alerts",
            value: unreadCount,
            tone: "text-rose-600 dark:text-rose-400",
          },
        ].map((k) => (
          <div key={k.label} className="cp-card p-5">
            <div className={`text-3xl font-bold tabular-nums ${k.tone}`}>{k.value}</div>
            <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              {k.label}
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* My Reports */}
        <section className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              My Submitted Reports
            </h2>
            <select
              aria-label="Filter reports by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="cp-input w-auto py-1.5 text-xs"
            >
              <option value="ALL">All Statuses</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="PENDING_VERIFICATION">Pending Verification</option>
              <option value="RESOLVED">Resolved</option>
            </select>
          </div>

          {loading ? (
            <CardListSkeleton count={3} />
          ) : filtered.length === 0 ? (
            <div className="cp-card p-10 text-center space-y-3">
              <MapPin className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No reports found yet
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Spot a pothole, broken streetlight, or water leak? Report it in under a minute.
              </p>
              <Link href="/report" className="cp-btn-primary">
                Submit Your First Report
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((r) => (
                <Link
                  key={r.id}
                  href={`/reports/${r.id}`}
                  className="cp-card p-5 block hover:border-brand-300 dark:hover:border-brand-600 transition"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-brand-600 dark:text-brand-400">
                        {r.trackingCode}
                      </span>
                      <CategoryLabel category={r.category} />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <PriorityPill score={r.priorityScore} />
                      <StatusBadge status={r.status} />
                    </div>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {r.title}
                  </h3>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{r.address}</span>
                    <div className="flex items-center gap-2">
                      <SeverityBadge severity={r.severity} />
                      <span>{formatRelativeTime(r.createdAt)}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Notifications */}
        <aside id="notifications" className="lg:col-span-4 cp-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-brand-600 dark:text-brand-400" />
              Notifications
            </h2>
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
              You&apos;re all caught up. Updates appear here when your reports change status.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3 text-xs transition ${
                    n.isRead
                      ? "bg-white dark:bg-slate-800/50 border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                      : "bg-brand-50/60 dark:bg-brand-950/40 border-brand-200 dark:border-brand-800 text-slate-800 dark:text-slate-100"
                  }`}
                >
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {n.title}
                  </div>
                  <p className="mt-1 leading-relaxed">{n.body}</p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{formatRelativeTime(n.createdAt)}</span>
                    {n.report && (
                      <Link
                        href={`/reports/${n.report.id}`}
                        className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                      >
                        View {n.report.trackingCode} →
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
