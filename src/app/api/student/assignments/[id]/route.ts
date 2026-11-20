import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";

/** 学生进入任务（试卷模式）：返回任务信息 + 按序题目（含题面精简）+ 我的每题完成状态 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const studentId = Number(request.nextUrl.searchParams.get("studentId") || "0");
  const id = Number((await params).id || "0");
  if (!studentId || !id) return NextResponse.json({ ok: false, error: "参数不完整" });
  if (!(await requireStudentAuth(request, studentId)))
    return NextResponse.json(
      { ok: false, error: "登录已失效，请重新登录" },
      { status: 401 }
    );
  const store = getStore();
  if (!(await store.studentCanAccessAssignment(studentId, id)))
    return NextResponse.json({ ok: false, error: "任务不可访问" }, { status: 403 });

  const a = await store.getAssignment(id);
  if (!a) return NextResponse.json({ ok: false, error: "任务不存在" }, { status: 404 });
  const cls = await store.getClass(a.class_id);
  const pp = await store.assignmentProgress(studentId, id);

  // 依次取题（保留题号 seq 顺序）
  const questions: any[] = [];
  for (const qid of a.question_ids) {
    const q = await store.getQuestion(qid);
    if (!q) continue;
    questions.push({
      id: q.id,
      type: q.type,
      language: q.language,
      knowledge_point: q.knowledge_point,
      difficulty: q.difficulty,
      title: q.title,
      stem: q.stem,
      options: q.options,
      analysis: q.type !== "program" ? q.analysis : "",
      exam_ref: q.exam_ref || "",
      solved: !!pp.perQuestion[qid],
    });
  }

  return NextResponse.json({
    ok: true,
    assignment: {
      id: a.id,
      className: cls ? String(cls.name) : "",
      title: a.title,
      deadline: a.deadline,
      ended: a.ended,
      created_at: a.created_at,
      total: questions.length,
      done: pp.done,
      questions,
    },
  });
}