import { NextRequest, NextResponse } from "next/server";
import { getStore, canStudentSeeQuestion } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";
import { checkObjectiveAnswer, normalizeMultiAnswer } from "@/lib/answers";

/** 单选/多选/判断统一判分；多选按选项集合严格比对。 */
export async function POST(request: NextRequest) {
  const { studentId, questionId, answer, assignmentId } = await request.json();
  if (!studentId || !questionId || answer === undefined) {
    return NextResponse.json({ ok: false, error: "参数不完整" });
  }
  if (!(await requireStudentAuth(request, Number(studentId))))
    return NextResponse.json(
      { ok: false, error: "登录已失效，请重新登录" },
      { status: 401 }
    );
  // 数据隔离：学生只能提交本班教师私有题库的题
  if (!(await canStudentSeeQuestion(Number(studentId), Number(questionId)))) {
    return NextResponse.json({ ok: false, error: "题目不存在" });
  }
  const store = getStore();
  const q = await store.getQuestion(Number(questionId));
  if (!q) return NextResponse.json({ ok: false, error: "题目不存在" });
  if (q.type !== "choice" && q.type !== "multi" && q.type !== "judge") {
    return NextResponse.json({ ok: false, error: "题型不支持" });
  }

  const submitted = q.type === "multi" ? normalizeMultiAnswer(answer) : String(answer).trim();
  if (!submitted) return NextResponse.json({ ok: false, error: q.type === "multi" ? "请至少选择一个选项" : "请先作答" });
  const isCorrect = checkObjectiveAnswer(q.type, submitted, q.answer);
  if (assignmentId) {
    const allowed = await store.studentCanAccessAssignment(Number(studentId), Number(assignmentId));
    const items = allowed ? await store.getAssignmentItems(Number(assignmentId)) : [];
    if (!allowed || !items.includes(Number(questionId))) {
      return NextResponse.json({ ok: false, error: "任务尚未发布、已结束或不包含该题" }, { status: 403 });
    }
  }

  const result = isCorrect ? "correct" : "wrong";
  await store.addRecord({
    student_id: Number(studentId),
    question_id: Number(questionId),
    type: q.type,
    submitted,
    result,
    is_correct: isCorrect ? 1 : 0,
  });
  await store.bumpQuestion(Number(questionId), isCorrect);
  if (isCorrect && assignmentId) {
    await store.recordAssignmentProgress(
      Number(assignmentId),
      Number(studentId),
      Number(questionId),
      true,
    );
  }

  return NextResponse.json({
    ok: true,
    correct: isCorrect,
    correctAnswer: q.answer,
    analysis: q.analysis,
    status: isCorrect ? "AC" : "WA",
  });
}