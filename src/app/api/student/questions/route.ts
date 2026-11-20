import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const studentId = Number(sp.get("studentId") || "0");
  if (!studentId || !(await requireStudentAuth(request, studentId)))
    return NextResponse.json(
      { ok: false, error: "登录已失效，请重新登录" },
      { status: 401 }
    );
  const store = getStore();
  const solved = await store.solvedQuestionIds(studentId);
  // 数据隔离（第十轮可见性）：学生只能看到 public 练习池 ∪ 本班任务布置过的题
  const questions = (
    await store.listVisibleQuestionsForStudent(studentId, {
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
    exam_ref: q.exam_ref || "",
    visibility: q.visibility,
    solved: solved.has(q.id),
    submit_count: q.submit_count,
    correct_count: q.correct_count,
  }));
  return NextResponse.json({ questions });
}

export const dynamic = "force-dynamic";