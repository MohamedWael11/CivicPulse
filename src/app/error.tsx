"use client";

import React from "react";
import { AlertTriangle } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center">
      <div className="cp-card p-8 space-y-4">
        <AlertTriangle className="h-10 w-10 text-rose-600 dark:text-rose-400 mx-auto" />
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Something went wrong
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {error.message || "An unexpected error occurred while loading this page."}
        </p>
        <button onClick={reset} className="cp-btn-primary">
          Try again
        </button>
      </div>
    </div>
  );
}
