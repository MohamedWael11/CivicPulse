import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "CivicPulse — AI-Powered Civic Infrastructure Platform",
  description:
    "Report, triage, dispatch, and verify municipal infrastructure repairs with AI categorization, duplicate detection, and live OpenStreetMap operations.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <AuthProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-slate-200 bg-white mt-16">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-brand-600 text-white font-bold text-[11px]">
                  CP
                </span>
                <span className="font-semibold text-slate-700">CivicPulse</span>
                <span>• Open311 GeoReport v2 Compatible</span>
              </div>
              <div className="flex items-center gap-5">
                <a href="/api/open311/v2/services" className="hover:text-brand-600 transition">
                  Open311 Services
                </a>
                <a href="/api/open311/v2/requests" className="hover:text-brand-600 transition">
                  Open311 Requests
                </a>
                <a href="/api/health" className="hover:text-brand-600 transition">
                  System Health
                </a>
              </div>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
