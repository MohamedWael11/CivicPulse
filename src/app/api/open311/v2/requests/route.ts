import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  CATEGORY_LABELS,
  CATEGORY_OPEN311_CODES,
  type Category,
} from "@/lib/constants";

// Open311 GeoReport v2 compatible public service requests endpoint
export async function GET(req: NextRequest) {
  const statusParam = req.nextUrl.searchParams.get("status");
  const where =
    statusParam === "open"
      ? { status: { notIn: ["RESOLVED", "REJECTED"] } }
      : statusParam === "closed"
      ? { status: { in: ["RESOLVED", "REJECTED"] } }
      : undefined;

  const reports = await prisma.report.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      trackingCode: true,
      status: true,
      category: true,
      title: true,
      description: true,
      address: true,
      latitude: true,
      longitude: true,
      imageUrl: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const payload = reports.map((r) => ({
    service_request_id: r.trackingCode,
    status: ["RESOLVED", "REJECTED"].includes(r.status) ? "closed" : "open",
    status_notes: r.status,
    service_name: CATEGORY_LABELS[r.category as Category] ?? r.category,
    service_code:
      CATEGORY_OPEN311_CODES[r.category as Category] ?? "CP-OTHER-10",
    description: `${r.title} — ${r.description}`,
    agency_responsible: "CivicPulse Municipal Operations",
    requested_datetime: r.createdAt.toISOString(),
    updated_datetime: r.updatedAt.toISOString(),
    address: r.address,
    lat: r.latitude,
    long: r.longitude,
    media_url: r.imageUrl || undefined,
  }));

  return NextResponse.json(payload);
}
