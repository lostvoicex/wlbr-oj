import { NextRequest, NextResponse } from "next/server";
import { tutorTurn } from "@/lib/tutor";
import { getForwardHeaders } from "@/lib/forward";

export async function POST(request: NextRequest) {
  const body = await request.json();
  const headers = getForwardHeaders(request.headers);
  const out = await tutorTurn({
    studentId: Number(body.studentId),
    questionId: Number(body.questionId),
    message: body.message ?? "",
    judgeResult: body.judgeResult,
    judgeDetail: body.judgeDetail,
    headers,
  });
  return NextResponse.json({ ok: true, ...out });
}

export const runtime = "nodejs";
export const maxDuration = 120;