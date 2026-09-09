import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireStudent } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const id = Number(request.nextUrl.searchParams.get("id") || "0");
  const studentId = Number(
    request.nextUrl.searchParams.get("studentId") || "0"
  );
  // 学生身份失效（被删除）→ 401 引导重新登录
  if (studentId && !(await requireStudent(request)))
    return NextResponse.json(
      { ok: false, error: "登录已失效，请重新登录" },
      { status: 401 }
    );
  const store = getStore();
  const q = await store.getQuestion(id);
  if (!q) return NextResponse.json({ ok: false, error: "题目不存在" });
  // 数据隔离：学生只能访问本班教师私有题库，不能看别班教师的题
  if (studentId && q.teacher_id) {
    const student = await store.getStudent(studentId);
    const cls = student ? await store.getClass(student.class_id) : undefined;
    if (!cls || cls.teacher_id !== q.teacher_id)
      return NextResponse.json({ ok: false, error: "题目不存在" });
  }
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
      exam_ref: q.exam_ref || "",
      correctAnswer: q.type !== "program" ? q.answer : "",
      analysis: q.analysis,
      test_cases: q.type === "program" ? (q.test_cases || []).slice(0, 2) : [],
      time_limit_ms: q.time_limit_ms,
      memory_limit_mb: q.memory_limit_mb,
      solved,
    },
  });
}