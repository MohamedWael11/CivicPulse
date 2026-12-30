import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function getDatasourceUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;

  // On Vercel serverless, Supabase session mode (port 5432) has a strict 15-client cap.
  // Automatically route Supabase pooler traffic through transaction mode (port 6543) with connection_limit=1.
  if (
    (process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV)) &&
    raw.includes("pooler.supabase.com")
  ) {
    try {
      const u = new URL(raw);
      if (u.port === "5432" || !u.port) {
        u.port = "6543";
      }
      if (!u.searchParams.has("pgbouncer")) {
        u.searchParams.set("pgbouncer", "true");
      }
      if (!u.searchParams.has("connection_limit")) {
        u.searchParams.set("connection_limit", "1");
      }
      return u.toString();
    } catch {
      return raw;
    }
  }

  return raw;
}

const datasourceUrl = getDatasourceUrl();

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(datasourceUrl ? { datasourceUrl } : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

// Cache PrismaClient across warm serverless invocations in production as well as dev
globalForPrisma.prisma = prisma;
