import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const studentId = Number(
    request.nextUrl.searchParams.get("studentId") || "0"
  );
  if (studentId && !(await requireStudentAuth(request, studentId)))
    return NextResponse.json(
      { ok: false, error: "登录已失效，请重新登录" },
      { status: 401 }
    );
  const store = getStore();
  if (!studentId) return NextResponse.json({ error: "缺少学生ID" });
  const stats = await store.studentStats(studentId);
  const done = await store.recordsByStudent(studentId);
  const byType = (stats.byType || []).map((t) => ({
    type: t.type,
    total: t.total,
    correct: t.correct,
  }));
  const byDifficulty = (stats.byDifficulty || [])
    .filter((d) => d.difficulty)
    .map((d) => ({
      difficulty: d.difficulty,
      total: d.total,
      correct: d.correct,
    }));
  const byKnowledgePoint = (stats.byKnowledgePoint || []).map((k) => ({
    name: k.kp,
    total: k.total,
    correct: k.correct,
    accuracy: k.accuracy,
  }));
  return NextResponse.json({
    total: stats.total,
    correct: stats.correct,
    accuracy: stats.total
      ? Math.round((stats.correct / stats.total) * 100)
      : 0,
    byType,
    byDifficulty,
    byKnowledgePoint,
    done: done.length,
  });
}