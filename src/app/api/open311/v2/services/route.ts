import { NextResponse } from "next/server";
import {
  CATEGORIES,
  CATEGORY_DEPARTMENTS,
  CATEGORY_LABELS,
  CATEGORY_OPEN311_CODES,
} from "@/lib/constants";

// Open311 GeoReport v2 compatible service discovery endpoint
export async function GET() {
  const services = CATEGORIES.map((cat) => ({
    service_code: CATEGORY_OPEN311_CODES[cat],
    service_name: CATEGORY_LABELS[cat],
    description: `Report ${CATEGORY_LABELS[cat].toLowerCase()} issues to ${CATEGORY_DEPARTMENTS[cat]}.`,
    metadata: false,
    type: "realtime",
    group: CATEGORY_DEPARTMENTS[cat],
  }));

  return NextResponse.json(services);
}
