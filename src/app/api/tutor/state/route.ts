import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";

export async function GET(request: NextRequest) {
  const studentId = Number(request.nextUrl.searchParams.get("studentId") || "0");
  const questionId = Number(request.nextUrl.searchParams.get("questionId") || "0");
  const store = getStore();
  const g = await store.getGuidance(studentId, questionId);
  if (!g) return NextResponse.json({ ok: true, level: 0, stuck: 0, history: [] });
  return NextResponse.json({
    ok: true,
    level: g.level,
    stuck: g.stuck_rounds,
    history: JSON.parse(g.history || "[]"),
  });
}