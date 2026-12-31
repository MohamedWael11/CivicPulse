import {
  CATEGORY_LABELS,
  SEVERITY_COLORS,
  SEVERITY_LABELS,
  STATUS_COLORS,
  STATUS_LABELS,
  type Category,
  type ReportStatus,
  type Severity,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

export function StatusBadge({ status }: { status: string }) {
  const s = status as ReportStatus;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap dark:ring-opacity-40",
        STATUS_COLORS[s] ??
          "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
      )}
    >
      {STATUS_LABELS[s] ?? status}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  const s = severity as Severity;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap",
        SEVERITY_COLORS[s] ??
          "bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300"
      )}
    >
      {SEVERITY_LABELS[s] ?? severity}
    </span>
  );
}

export function CategoryLabel({ category }: { category: string }) {
  return (
    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
      {CATEGORY_LABELS[category as Category] ?? category}
    </span>
  );
}

export function PriorityPill({ score }: { score: number }) {
  const tone =
    score >= 80
      ? "bg-rose-600 text-white"
      : score >= 62
      ? "bg-orange-500 text-white"
      : score >= 40
      ? "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300"
      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-lg px-2 py-0.5 text-xs font-bold tabular-nums",
        tone
      )}
      title="AI Urgency & Priority Score (0–99)"
    >
      P{score}
    </span>
  );
}
