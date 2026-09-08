import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";

export async function GET(request: NextRequest) {
  const id = Number(request.nextUrl.searchParams.get("id") || "0");
  const studentId = Number(
    request.nextUrl.searchParams.get("studentId") || "0"
  );
  const store = getStore();
  const q = await store.getQuestion(id);
  if (!q) return NextResponse.json({ ok: false, error: "题目不存在" });
  const solved = studentId ? await store.hasSolved(studentId, id, true) : false;
  return NextResponse.json({
    ok: true,
    question: {
      id: q.id,
      type: q.type,
      language: q.language,
      knowledge_point: q.knowledge_point,
      difficulty: q.difficulty,
      title: q.title,
      stem: q.stem,
      options: q.options,
      correctAnswer: q.type !== "program" ? q.answer : "",
      analysis: q.analysis,
      test_cases: q.type === "program" ? (q.test_cases || []).slice(0, 2) : [],
      time_limit_ms: q.time_limit_ms,
      memory_limit_mb: q.memory_limit_mb,
      solved,
    },
  });
}