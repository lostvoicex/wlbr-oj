import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireStudent } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const studentId = Number(sp.get("studentId") || "0");
  if (studentId && !(await requireStudent(request)))
    return NextResponse.json(
      { ok: false, error: "登录已失效，请重新登录" },
      { status: 401 }
    );
  const store = getStore();
  const solved = studentId
    ? await store.solvedQuestionIds(studentId)
    : new Set<number>();
  // 数据隔离：学生只能看到本班教师私有题库里的题
  let teacherId: number | undefined;
  if (studentId) {
    const student = await store.getStudent(studentId);
    if (student) {
      const cls = await store.getClass(student.class_id);
      teacherId = cls?.teacher_id;
    }
  }
  const questions = (
    await store.listQuestions(
      {
        type: sp.get("type") || "all",
        difficulty: sp.get("difficulty")
          ? Number(sp.get("difficulty"))
          : undefined,
        knowledge_point: sp.get("knowledgePoint") || "all",
        language: sp.get("language") || "all",
      },
      teacherId,
    )
  ).map((q) => ({
    id: q.id,
    type: q.type,
    language: q.language,
    knowledge_point: q.knowledge_point,
    difficulty: q.difficulty,
    title: q.title,
    exam_ref: q.exam_ref || "",
    solved: solved.has(q.id),
    submit_count: q.submit_count,
    correct_count: q.correct_count,
  }));
  return NextResponse.json({ questions });
}

export const dynamic = "force-dynamic";