import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const studentId = Number(sp.get("studentId") || "0");
  const store = getStore();
  const solved = studentId
    ? await store.solvedQuestionIds(studentId)
    : new Set<number>();
  const questions = (
    await store.listQuestions({
      type: sp.get("type") || "all",
      difficulty: sp.get("difficulty")
        ? Number(sp.get("difficulty"))
        : undefined,
      knowledge_point: sp.get("knowledgePoint") || "all",
      language: sp.get("language") || "all",
    })
  ).map((q) => ({
    id: q.id,
    type: q.type,
    language: q.language,
    knowledge_point: q.knowledge_point,
    difficulty: q.difficulty,
    title: q.title,
    solved: solved.has(q.id),
    submit_count: q.submit_count,
    correct_count: q.correct_count,
  }));
  return NextResponse.json({ questions });
}

export const dynamic = "force-dynamic";