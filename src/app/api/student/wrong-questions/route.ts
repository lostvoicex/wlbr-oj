import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const studentId = Number(req.nextUrl.searchParams.get("studentId") || "0");
  if (!studentId || !(await requireStudentAuth(req, studentId)))
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 });
  const store = getStore();
  const questions = await store.wrongQuestions(studentId);
  // 按知识点分组
  const groups: Record<string, any[]> = {};
  for (const q of questions) {
    const kp = q.knowledgePoint;
    if (!groups[kp]) groups[kp] = [];
    groups[kp].push(q);
  }
  return NextResponse.json({ ok: true, questions, groups, total: questions.length });
}
