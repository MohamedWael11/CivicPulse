"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MapPin,
  MessageSquare,
  RotateCcw,
  Sparkles,
  ThumbsUp,
  Upload,
  UserCheck,
  Wrench,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { CategoryLabel, PriorityPill, SeverityBadge, StatusBadge } from "@/components/Badges";
import { DashboardSkeleton } from "@/components/ui/Loading";
import { formatDateTime, formatRelativeTime } from "@/lib/utils";

const LeafletMap = dynamic(() => import("@/components/LeafletMap"), { ssr: false });

interface ReportDetail {
  id: string;
  trackingCode: string;
  title: string;
  description: string;
  category: string;
  severity: string;
  status: string;
  priorityScore: number;
  latitude: number;
  longitude: number;
  address: string;
  neighborhood: string | null;
  imageUrl: string | null;
  completionImageUrl: string | null;
  aiSuggestedCategory: string | null;
  aiConfidence: number | null;
  aiSeverityReason: string | null;
  aiEngine: string;
  duplicateScore: number | null;
  duplicateOf: { id: string; trackingCode: string; title: string; status: string } | null;
  upvotes: number;
  slaHours: number;
  dueAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  reporter: { id: string; name: string; role: string };
  assignedTo: { id: string; name: string; department: string | null; email: string } | null;
  updates: {
    id: string;
    type: string;
    fromStatus: string | null;
    toStatus: string | null;
    message: string;
    imageUrl: string | null;
    isInternal: boolean;
    createdAt: string;
    author: { name: string; role: string; department: string | null };
  }[];
}

interface StaffOption {
  id: string;
  name: string;
  department: string | null;
}

export default function ReportDetailPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const createdBanner = searchParams.get("created") === "1";
  const { user } = useAuth();

  const [report, setReport] = useState<ReportDetail | null>(null);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [noteText, setNoteText] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [postingNote, setPostingNote] = useState(false);

  const [assigneeId, setAssigneeId] = useState("");
  const [completionUrl, setCompletionUrl] = useState("");
  const [uploadingProof, setUploadingProof] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/reports/${params.id}`, { cache: "no-store" });
      if (!res.ok) {
        setError("Report not found.");
        return;
      }
      const data = await res.json();
      setReport(data.report);
      setAssigneeId(data.report.assignedTo?.id || "");
      setCompletionUrl(data.report.completionImageUrl || "");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  useEffect(() => {
    if (user?.role === "ADMIN") {
      fetch("/api/users?role=STAFF")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.users) setStaff(d.users);
        })
        .catch(() => {});
    }
  }, [user]);

  async function patchReport(payload: Record<string, unknown>, okMsg: string) {
    if (actionBusy) return;
    setActionBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/reports/${params.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Update failed.");
        return;
      }
      setFeedback(okMsg);
      await loadReport();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleCompletionUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Upload failed.");
        return;
      }
      setCompletionUrl(data.url);
    } finally {
      setUploadingProof(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteText.trim() || postingNote) return;
    setPostingNote(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports/${params.id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: noteText.trim(), isInternal }),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(d.error || "Could not post note.");
        return;
      }
      setNoteText("");
      await loadReport();
    } finally {
      setPostingNote(false);
    }
  }

  async function handleUpvote() {
    const res = await fetch(`/api/reports/${params.id}/upvote`, { method: "POST" });
    if (res.ok) {
      const d = await res.json();
      setReport((prev) =>
        prev ? { ...prev, upvotes: d.upvotes, priorityScore: d.priorityScore } : prev
      );
    } else {
      setError("Please sign in to upvote this issue.");
    }
  }

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (!report) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="cp-card p-8">
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">Report not found</h1>
          <Link href="/map" className="cp-btn-primary mt-4">
            Back to Live Map
          </Link>
        </div>
      </div>
    );
  }

  const isAssignedStaff = user?.role === "STAFF" && report.assignedTo?.id === user.id;
  const isAdmin = user?.role === "ADMIN";

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          href={isAdmin ? "/admin" : user?.role === "STAFF" ? "/maintenance" : "/map"}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Link>
        <button onClick={handleUpvote} className="cp-btn-secondary py-1.5 text-xs">
          <ThumbsUp className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
          Confirm impact ({report.upvotes})
        </button>
      </div>

      {createdBanner && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>
            Report <strong>{report.trackingCode}</strong> submitted! Our AI assigned{" "}
            <strong>{report.severity}</strong> priority ({report.slaHours}h target SLA).
          </span>
        </div>
      )}

      {feedback && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Main Column */}
        <div className="lg:col-span-8 space-y-6">
          <div className="cp-card p-6 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-brand-50 dark:bg-brand-950/60 px-2.5 py-1 text-xs font-bold text-brand-700 dark:text-brand-300">
                  {report.trackingCode}
                </span>
                <CategoryLabel category={report.category} />
              </div>
              <div className="flex items-center gap-2">
                <PriorityPill score={report.priorityScore} />
                <SeverityBadge severity={report.severity} />
                <StatusBadge status={report.status} />
              </div>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              {report.title}
            </h1>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {report.description}
            </p>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                {report.address}
                {report.neighborhood ? ` (${report.neighborhood})` : ""}
              </span>
              <span>
                Reported by{" "}
                <strong className="text-slate-700 dark:text-slate-200">
                  {report.reporter.name}
                </strong>
              </span>
              <span>{formatDateTime(report.createdAt)}</span>
            </div>

            {report.duplicateOf && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  AI flagged this as a possible duplicate (
                  {Math.round((report.duplicateScore ?? 0) * 100)}% match) of{" "}
                  <Link href={`/reports/${report.duplicateOf.id}`} className="font-bold underline">
                    {report.duplicateOf.trackingCode}: {report.duplicateOf.title}
                  </Link>
                </span>
              </div>
            )}
          </div>

          {/* Before / After Photo Evidence */}
          {(report.imageUrl || report.completionImageUrl) && (
            <div className="cp-card p-6 space-y-4">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Photographic Evidence
              </h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                    Reported Issue (Before)
                  </div>
                  {report.imageUrl ? (
                    <div className="cp-media-frame">
                      <img
                        src={report.imageUrl}
                        alt="Reported issue"
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                  ) : (
                    <div className="cp-media-frame border-dashed flex items-center justify-center text-xs text-slate-400">
                      No initial photo uploaded
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 mb-2">
                    Completion Proof (After)
                  </div>
                  {report.completionImageUrl ? (
                    <div className="cp-media-frame border-emerald-200 dark:border-emerald-800">
                      <img
                        src={report.completionImageUrl}
                        alt="Completion verification"
                        className="h-full w-full object-cover object-center"
                      />
                    </div>
                  ) : (
                    <div className="cp-media-frame border-dashed flex items-center justify-center text-xs text-slate-400">
                      Pending field verification photo
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Location Mini Map */}
          <div className="cp-card p-4">
            <LeafletMap
              reports={[report]}
              center={[report.latitude, report.longitude]}
              zoom={15}
              heightClass="h-64"
            />
          </div>

          {/* Timeline & Notes */}
          <div className="cp-card p-6 space-y-5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-brand-600 dark:text-brand-400" />
              Activity Timeline ({report.updates.length})
            </h2>

            {user && (
              <form
                onSubmit={handleAddNote}
                className="space-y-2.5 pb-4 border-b border-slate-100 dark:border-slate-800"
              >
                <textarea
                  rows={2}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  className="cp-input"
                  placeholder="Add a status update, observation, or field note..."
                />
                <div className="flex items-center justify-between gap-2">
                  {isAdmin || user.role === "STAFF" ? (
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isInternal}
                        onChange={(e) => setIsInternal(e.target.checked)}
                        className="rounded border-slate-300 dark:border-slate-600"
                      />
                      Internal staff note (hidden from citizens)
                    </label>
                  ) : (
                    <span />
                  )}
                  <button
                    type="submit"
                    disabled={postingNote}
                    className="cp-btn-primary py-1.5 text-xs"
                  >
                    {postingNote ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Posting...
                      </>
                    ) : (
                      "Post note"
                    )}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-4">
              {report.updates.map((u) => (
                <div
                  key={u.id}
                  className="relative pl-5 border-l-2 border-slate-200 dark:border-slate-700"
                >
                  <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-brand-600 dark:bg-brand-400" />
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {u.author.name}
                    </span>
                    <span className="text-[10px] uppercase font-semibold text-slate-400">
                      {u.author.role}
                    </span>
                    {u.isInternal && (
                      <span className="rounded bg-amber-100 dark:bg-amber-900/50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                        INTERNAL
                      </span>
                    )}
                    <span className="text-slate-400 ml-auto">
                      {formatRelativeTime(u.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{u.message}</p>
                  {u.imageUrl && (
                    <img
                      src={u.imageUrl}
                      alt="Timeline attachment"
                      className="mt-2 h-32 rounded-lg border border-slate-200 dark:border-slate-700 object-cover"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Side Column: AI + Role Controls */}
        <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-20">
          {/* AI Assessment Card */}
          <div className="cp-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Sparkles className="h-4 w-4 text-brand-600 dark:text-brand-400" />
              AI Assessment
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
                <div className="text-slate-500 dark:text-slate-400">Confidence</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white">
                  {Math.round((report.aiConfidence ?? 0.8) * 100)}%
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
                <div className="text-slate-500 dark:text-slate-400">Target SLA</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white">
                  {report.slaHours}h
                </div>
              </div>
            </div>
            {report.aiSeverityReason && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {report.aiSeverityReason}
              </p>
            )}
            <div className="text-[11px] text-slate-400">
              Engine: <span className="font-mono">{report.aiEngine}</span>
            </div>
          </div>

          {/* Assigned Crew */}
          <div className="cp-card p-5 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Assigned Maintenance
            </div>
            {report.assignedTo ? (
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {report.assignedTo.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {report.assignedTo.department || "Field Operations"}
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Unassigned — awaiting dispatch.
              </div>
            )}
          </div>

          {/* Staff Action Panel */}
          {(isAssignedStaff || isAdmin) && report.status !== "RESOLVED" && (
            <div className="cp-card p-5 space-y-4 border-amber-200 dark:border-amber-800/70 bg-amber-50/30 dark:bg-amber-950/20">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Wrench className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                Field Execution Controls
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Upload Completion Verification Photo
                </label>
                <label className="cp-btn-secondary w-full cursor-pointer text-xs py-2">
                  {uploadingProof ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {uploadingProof
                    ? "Uploading to cloud..."
                    : completionUrl
                    ? "Replace Proof Photo"
                    : "Attach After Photo"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleCompletionUpload}
                    disabled={uploadingProof}
                    className="hidden"
                  />
                </label>
                {completionUrl && (
                  <img
                    src={completionUrl}
                    alt="Completion preview"
                    className="h-28 w-full object-cover rounded-lg border border-emerald-200 dark:border-emerald-800"
                  />
                )}
              </div>

              <div className="grid gap-2">
                <button
                  disabled={actionBusy || uploadingProof}
                  onClick={() =>
                    patchReport(
                      { status: "IN_PROGRESS", note: "Crew started work on site." },
                      "Status updated to In Progress."
                    )
                  }
                  className="cp-btn-secondary w-full text-xs py-2"
                >
                  Mark In Progress
                </button>
                <button
                  disabled={actionBusy || uploadingProof}
                  onClick={() =>
                    patchReport(
                      {
                        status: "PENDING_VERIFICATION",
                        completionImageUrl: completionUrl || null,
                        note: completionUrl
                          ? "Work completed with verification photo attached. Ready for admin sign-off."
                          : "Work completed. Ready for admin verification.",
                      },
                      "Submitted for admin verification."
                    )
                  }
                  className="cp-btn-primary w-full text-xs py-2"
                >
                  {actionBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Submit Completion for Verification
                </button>
              </div>
            </div>
          )}

          {/* Admin Controls */}
          {isAdmin && (
            <div className="cp-card p-5 space-y-4 border-brand-200 dark:border-brand-800/70 bg-brand-50/30 dark:bg-brand-950/20">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <UserCheck className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                Operations Admin Controls
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="assignee"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Assign Maintenance Staff
                </label>
                <select
                  id="assignee"
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="cp-input py-2 text-xs"
                >
                  <option value="">Unassigned</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.department || "Field"})
                    </option>
                  ))}
                </select>
                <button
                  disabled={actionBusy || !assigneeId}
                  onClick={() =>
                    patchReport(
                      { assignedToId: assigneeId, status: "ASSIGNED" },
                      "Task assigned and staff notified."
                    )
                  }
                  className="cp-btn-primary w-full text-xs py-2"
                >
                  Assign &amp; Dispatch
                </button>
              </div>

              <div className="pt-3 border-t border-brand-100 dark:border-brand-900 grid gap-2">
                <button
                  disabled={actionBusy || report.status === "RESOLVED"}
                  onClick={() =>
                    patchReport(
                      {
                        status: "RESOLVED",
                        note: "Completion verified by Operations Admin. Ticket closed.",
                      },
                      "Incident verified and closed as RESOLVED."
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Verify &amp; Close (Resolved)
                </button>

                {report.status === "PENDING_VERIFICATION" && (
                  <button
                    disabled={actionBusy}
                    onClick={() =>
                      patchReport(
                        {
                          status: "IN_PROGRESS",
                          note: "Rework requested by Operations Admin: additional repair verification required.",
                        },
                        "Rework requested; ticket returned to In Progress."
                      )
                    }
                    className="cp-btn-secondary text-xs py-2"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Request Rework
                  </button>
                )}

                <button
                  disabled={actionBusy || report.status === "REJECTED"}
                  onClick={() =>
                    patchReport(
                      { status: "REJECTED", note: "Closed as duplicate or invalid report." },
                      "Report marked as Rejected."
                    )
                  }
                  className="cp-btn-danger text-xs py-2"
                >
                  Reject / Duplicate Close
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
