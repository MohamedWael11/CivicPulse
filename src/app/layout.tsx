import type { Metadata } from "next";
import React, { Suspense } from "react";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import { Navbar } from "@/components/Navbar";
import { NavigationProgress } from "@/components/ui/Loading";

export const metadata: Metadata = {
  title: "CivicPulse — AI-Powered Civic Infrastructure Platform",
  description:
    "Report, triage, dispatch, and verify municipal infrastructure repairs with AI categorization, duplicate detection, Multi-Agent RAG, and live OpenStreetMap operations.",
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var t = localStorage.getItem('cp_theme') || 'system';
    var d = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', d);
    document.documentElement.style.colorScheme = d ? 'dark' : 'light';
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <ThemeProvider>
          <AuthProvider>
            <Suspense fallback={null}>
              <NavigationProgress />
            </Suspense>
            <Navbar />
            <main className="flex-1">{children}</main>
            <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-16">
              <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-brand-600 text-white font-bold text-[11px]">
                    CP
                  </span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    CivicPulse
                  </span>
                  <span>• Open311 GeoReport v2 Compatible</span>
                </div>
                <div className="flex items-center gap-5">
                  <a
                    href="/api/open311/v2/services"
                    className="hover:text-brand-600 dark:hover:text-brand-400 transition"
                  >
                    Open311 Services
                  </a>
                  <a
                    href="/api/open311/v2/requests"
                    className="hover:text-brand-600 dark:hover:text-brand-400 transition"
                  >
                    Open311 Requests
                  </a>
                  <a
                    href="/api/health"
                    className="hover:text-brand-600 dark:hover:text-brand-400 transition"
                  >
                    System Health
                  </a>
                </div>
              </div>
            </footer>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
