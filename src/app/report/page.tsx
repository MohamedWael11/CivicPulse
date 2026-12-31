"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  LocateFixed,
  Sparkles,
  Upload,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { BrandedLoader, DashboardSkeleton } from "@/components/ui/Loading";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  SEVERITIES,
  type Category,
  type Severity,
} from "@/lib/constants";

const LocationPicker = dynamic(() => import("@/components/LocationPicker"), {
  ssr: false,
  loading: () => (
    <div className="h-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
      <BrandedLoader label="Loading location picker..." className="py-4" />
    </div>
  ),
});

interface AIAnalysisPreview {
  suggestedCategory: Category;
  confidence: number;
  severity: Severity;
  priorityScore: number;
  slaHours: number;
  reasons: string[];
  engine: string;
  potentialDuplicates: {
    id: string;
    trackingCode: string;
    title: string;
    distanceMeters: number;
    combinedScore: number;
    address: string;
  }[];
}

export default function ReportIssuePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>("");
  const [severity, setSeverity] = useState<string>("");
  const [address, setAddress] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [latitude, setLatitude] = useState(40.7128);
  const [longitude, setLongitude] = useState(-74.006);
  const [imageUrl, setImageUrl] = useState<string>("");
  const [uploading, setUploading] = useState(false);

  const [analysis, setAnalysis] = useState<AIAnalysisPreview | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Image upload failed.");
        return;
      }
      setImageUrl(data.url);
    } catch {
      setError("Failed to upload image.");
    } finally {
      setUploading(false);
    }
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
      },
      () => {
        setError("Could not retrieve your location. Click on the map to pin it manually.");
      }
    );
  }

  async function runAIAnalysis() {
    if (!title.trim() && !description.trim()) {
      setError("Enter a title or description first so CivicPulse AI can analyze it.");
      return;
    }
    setError(null);
    setAnalyzing(true);
    try {
      const res = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description, latitude, longitude }),
      });
      const data = await res.json();
      if (res.ok) {
        setAnalysis(data);
        if (!category) setCategory(data.suggestedCategory);
        if (!severity) setSeverity(data.severity);
      }
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || uploading) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          category: category || undefined,
          severity: severity || undefined,
          latitude,
          longitude,
          address,
          neighborhood: neighborhood || undefined,
          imageUrl: imageUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to submit report.");
        return;
      }
      router.push(`/reports/${data.report.id}?created=1`);
    } catch {
      setError("Network error while submitting report.");
    } finally {
      setSubmitting(false);
    }
  }

  if (authLoading) {
    return <DashboardSkeleton />;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="cp-card p-8">
          <Camera className="h-10 w-10 text-brand-600 dark:text-brand-400 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-slate-950 dark:text-white">
            Sign in to report an issue
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Creating a free citizen account lets you attach photos, pin GPS coordinates, and track verified repairs.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Link href="/register" className="cp-btn-primary">
              Create account
            </Link>
            <Link href="/login" className="cp-btn-secondary">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
          Report an Infrastructure Issue
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Describe the problem, attach a photograph, and pin the exact location. Our AI checks severity and possible duplicates automatically.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-8 cp-card p-6 sm:p-8 space-y-6">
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
            <label htmlFor="title" className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
              Issue title
            </label>
            <input
              id="title"
              type="text"
              required
              minLength={4}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="cp-input"
              placeholder="e.g. Deep pothole in right lane near Main & 4th"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="description" className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Description
              </label>
              <button
                type="button"
                onClick={runAIAnalysis}
                disabled={analyzing}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 disabled:opacity-50"
              >
                {analyzing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {analyzing ? "Analyzing..." : "Run AI triage & duplicate check"}
              </button>
            </div>
            <textarea
              id="description"
              required
              minLength={10}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="cp-input"
              placeholder="Describe the size, hazard level, visibility, or how long the issue has been present..."
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="category" className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                Category <span className="font-normal text-slate-400">(AI auto-fills if blank)</span>
              </label>
              <select
                id="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="cp-input"
              >
                <option value="">Auto-detect with AI</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="severity" className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                Suggested Severity
              </label>
              <select
                id="severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="cp-input"
              >
                <option value="">Auto-estimate with AI</option>
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Photo upload */}
          <div>
            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
              Photograph evidence{" "}
              <span className="font-normal text-slate-400">(PNG/JPG/WEBP, max 5 MB)</span>
            </label>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <label className="cp-btn-secondary cursor-pointer">
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                {uploading
                  ? "Uploading to cloud storage..."
                  : imageUrl
                  ? "Replace photo"
                  : "Upload photo"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleFileChange}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
              {imageUrl && !uploading && (
                <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="h-4 w-4" />
                  Photo uploaded securely
                </div>
              )}
            </div>
            {imageUrl && (
              <div className="mt-3 max-w-sm">
                <div className="cp-media-frame">
                  <img
                    src={imageUrl}
                    alt="Uploaded issue evidence preview"
                    className="h-full w-full object-cover object-center"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Location picker */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Pin Location on Map
              </label>
              <button
                type="button"
                onClick={handleUseMyLocation}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                Use my GPS
              </button>
            </div>

            <LocationPicker
              latitude={latitude}
              longitude={longitude}
              onChange={(lat, lng) => {
                setLatitude(lat);
                setLongitude(lng);
              }}
            />

            <div className="grid sm:grid-cols-2 gap-3 text-xs text-slate-500 dark:text-slate-400">
              <div>
                Latitude:{" "}
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  {latitude}
                </span>
              </div>
              <div>
                Longitude:{" "}
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  {longitude}
                </span>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="address" className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Street address or intersection
                </label>
                <input
                  id="address"
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="cp-input"
                  placeholder="e.g. 220 Broadway, New York"
                />
              </div>
              <div>
                <label htmlFor="neighborhood" className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Neighborhood <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="neighborhood"
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="cp-input"
                  placeholder="e.g. Civic Center"
                />
              </div>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <Link href="/citizen" className="cp-btn-secondary">
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="cp-btn-primary px-6"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting report...
                </>
              ) : (
                "Submit Report"
              )}
            </button>
          </div>
        </form>

        {/* AI Triage Sidebar */}
        <aside className="lg:col-span-4 cp-card p-6 space-y-4 lg:sticky lg:top-20">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Sparkles className="h-4 w-4 text-brand-600 dark:text-brand-400" />
            AI Intelligence Preview
          </div>

          {analyzing ? (
            <BrandedLoader label="Running AI classification & duplicate check..." className="py-6" />
          ) : !analysis ? (
            <div className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Enter your issue title and description, then click{" "}
              <button
                type="button"
                onClick={runAIAnalysis}
                className="font-semibold text-brand-600 dark:text-brand-400 underline"
              >
                Run AI triage
              </button>{" "}
              to preview category classification, urgency score, SLA target, and nearby duplicates before submitting.
            </div>
          ) : (
            <div className="space-y-4 text-sm">
              <div className="rounded-xl bg-brand-50/70 dark:bg-brand-950/40 border border-brand-100 dark:border-brand-800 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-brand-700 dark:text-brand-300 uppercase">
                    Suggested Category
                  </span>
                  <span className="text-xs font-bold text-brand-700 dark:text-brand-300">
                    {Math.round(analysis.confidence * 100)}% conf
                  </span>
                </div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {CATEGORY_LABELS[analysis.suggestedCategory]}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <span className="rounded-lg bg-white dark:bg-slate-800 px-2 py-0.5 text-xs font-bold text-slate-800 dark:text-slate-100 border border-brand-100 dark:border-slate-700">
                    Priority {analysis.priorityScore}/99
                  </span>
                  <span className="rounded-lg bg-white dark:bg-slate-800 px-2 py-0.5 text-xs font-bold text-slate-800 dark:text-slate-100 border border-brand-100 dark:border-slate-700">
                    {analysis.severity} · {analysis.slaHours}h SLA
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  Engine: <span className="font-mono font-medium">{analysis.engine}</span>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1.5">
                  Reasoning Factors
                </div>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                  {analysis.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>

              {analysis.potentialDuplicates.length > 0 && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4" />
                    Possible Duplicates Detected
                  </div>
                  {analysis.potentialDuplicates.map((d) => (
                    <Link
                      key={d.id}
                      href={`/reports/${d.id}`}
                      className="block rounded-lg bg-white dark:bg-slate-800 border border-amber-200/80 dark:border-amber-800 p-2.5 text-xs hover:border-amber-400 transition"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white line-clamp-1">
                        {d.trackingCode}: {d.title}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                        {Math.round(d.combinedScore * 100)}% match
                        {d.distanceMeters >= 0 ? ` · ${d.distanceMeters}m away` : ""}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
