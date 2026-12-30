// CivicPulse — Runtime Environment Helper
// Never logs or exposes secret values.

export type DbProvider = "postgresql" | "sqlite";
export type StorageProvider = "vercel-blob" | "local-disk" | "unconfigured";

export function isVercelRuntime(): boolean {
  return process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
}

export function getDbProvider(): DbProvider {
  const url = process.env.DATABASE_URL || "";
  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) {
    return "postgresql";
  }
  return "sqlite";
}

export function isEphemeralSqliteOnVercel(): boolean {
  return isVercelRuntime() && getDbProvider() === "sqlite";
}

export function getStorageProvider(): StorageProvider {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return "vercel-blob";
  }
  if (isVercelRuntime()) {
    return "unconfigured";
  }
  return "local-disk";
}

export function getAiEngineName(): "gemini" | "local-heuristic" {
  return process.env.GEMINI_API_KEY ? "gemini" : "local-heuristic";
}

export function shouldUseSecureCookies(): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  return isVercelRuntime();
}
