import { NextRequest, NextResponse } from "next/server";
import { aiAnalyzeSchema } from "@/lib/validation";
import { analyzeReport } from "@/lib/ai";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = aiAnalyzeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid analysis payload" },
        { status: 400 }
      );
    }

    const result = await analyzeReport(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/ai/analyze error:", err);
    return NextResponse.json(
      { error: "AI analysis temporarily unavailable." },
      { status: 500 }
    );
  }
}
