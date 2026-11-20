import { NextRequest, NextResponse } from "next/server";
import { getStore, canStudentSeeQuestion } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";

/** 选择/判断通用判分：answer ∈ 正确集合则对。 */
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
  if (q.type !== "choice" && q.type !== "judge") {
    return NextResponse.json({ ok: false, error: "题型不支持" });
  }

  const given = String(answer).trim().toUpperCase();
  const expected = q.answer.toUpperCase();
  const isCorrect = given === expected;

  const result = isCorrect ? "correct" : "wrong";
  await store.addRecord({
    student_id: Number(studentId),
    question_id: Number(questionId),
    type: q.type,
    submitted: String(answer),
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