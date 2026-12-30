"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { MapPin, PlusCircle, RefreshCw, Search } from "lucide-react";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  SEVERITIES,
  STATUSES,
  STATUS_LABELS,
  type Category,
  type ReportStatus,
} from "@/lib/constants";
import { PriorityPill, SeverityBadge, StatusBadge } from "@/components/Badges";
import { formatRelativeTime } from "@/lib/utils";

const LeafletMap = dynamic(() => import("@/components/LeafletMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[520px] rounded-2xl border border-slate-200 bg-slate-100 flex items-center justify-center text-sm text-slate-500">
      Loading interactive OpenStreetMap...
    </div>
  ),
});

interface ReportSummary {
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
  neighborhood: string | null;
  upvotes: number;
  createdAt: string;
}

export default function LiveMapPage() {
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [severity, setSeverity] = useState("ALL");

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: "100", sort: "priority" });
      if (status !== "ALL") qs.set("status", status);
      if (category !== "ALL") qs.set("category", category);
      if (severity !== "ALL") qs.set("severity", severity);
      if (search.trim()) qs.set("search", search.trim());

      const res = await fetch(`/api/reports?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setReports(data.reports ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [status, category, severity, search]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 flex items-center gap-2">
            <MapPin className="h-6 w-6 text-brand-600" />
            Live Civic Infrastructure Map
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Explore real-time reported issues across the city. Click any pin for status and tracking details.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={loadReports} className="cp-btn-secondary">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link href="/report" className="cp-btn-primary">
            <PlusCircle className="h-4 w-4" />
            Report Issue
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="cp-card p-4 mb-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search address, title, ID..."
            className="cp-input pl-9"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="cp-input"
        >
          <option value="ALL">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s as ReportStatus]}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="cp-input"
        >
          <option value="ALL">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c as Category]}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by severity"
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          className="cp-input"
        >
          <option value="ALL">All Severities</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Map */}
      <LeafletMap reports={reports} heightClass="h-[480px]" />

      {/* Incident cards below */}
      <div className="mt-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">
            Nearby & Filtered Reports ({reports.length})
          </h2>
        </div>

        {loading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="cp-card p-5 animate-pulse h-32" />
            ))}
          </div>
        ) : reports.length === 0 ? (
          <div className="cp-card p-10 text-center text-sm text-slate-500">
            No reports match your current filters.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {reports.map((r) => (
              <Link
                key={r.id}
                href={`/reports/${r.id}`}
                className="cp-card p-5 hover:border-brand-300 transition flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-brand-600">{r.trackingCode}</span>
                  <div className="flex items-center gap-1.5">
                    <PriorityPill score={r.priorityScore} />
                    <StatusBadge status={r.status} />
                  </div>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 line-clamp-2">
                  {r.title}
                </h3>
                <p className="text-xs text-slate-500 line-clamp-1">{r.address}</p>
                <div className="mt-auto pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <SeverityBadge severity={r.severity} />
                  <span>{formatRelativeTime(r.createdAt)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
