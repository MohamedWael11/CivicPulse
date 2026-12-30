import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAiEngineName,
  getDbProvider,
  getStorageProvider,
  isEphemeralSqliteOnVercel,
} from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const dbProvider = getDbProvider();
  const storage = getStorageProvider();
  const aiEngine = getAiEngineName();
  const persistentDatabase = !isEphemeralSqliteOnVercel();

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: persistentDatabase ? "ok" : "degraded",
      service: "civicpulse",
      database: "connected",
      dbProvider,
      persistentDatabase,
      storage,
      aiEngine,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Health check error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      {
        status: "error",
        service: "civicpulse",
        database: "disconnected",
        dbProvider,
        persistentDatabase,
        storage,
        aiEngine,
      },
      { status: 503 }
    );
  }
}
