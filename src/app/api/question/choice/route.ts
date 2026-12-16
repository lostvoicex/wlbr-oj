import { NextRequest, NextResponse } from "next/server";
import { getStore, canStudentSeeQuestion } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";
import { checkObjectiveAnswer } from "@/lib/answers";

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

  // 统一将提交的字母(A/B/C)转换为选项文本，数据库答案可能存文本也可能存字母
  const opts = q.options || [];
  const letterToText = (letter: string): string => {
    if (/^[A-Z]$/i.test(letter)) {
      const idx = letter.toUpperCase().charCodeAt(0) - 65;
      return idx < opts.length ? opts[idx] : letter;
    }
    return letter;
  };

  let submitted: string;
  let isCorrect: boolean;
  if (q.type === "multi") {
    // 提交的是字母数组如 ["A","C"]，转为选项文本集合
    const submittedArr = Array.isArray(answer) ? answer : String(answer).split(/[,，、|]/);
    const submittedTexts = submittedArr.map(a => letterToText(String(a).trim())).filter(Boolean);
    submitted = submittedTexts.sort().join("|");
    // 数据库答案可能是 "选项1|选项2" 或 "A,C"
    const expectedTexts = q.answer.split(/[,，、|]/).map((a: string) => letterToText(a.trim())).filter(Boolean).sort().join("|");
    isCorrect = submitted === expectedTexts;
  } else if (q.type === "choice") {
    const raw = String(answer).trim();
    submitted = letterToText(raw);
    isCorrect = submitted.trim().toUpperCase() === q.answer.trim().toUpperCase();
  } else {
    // judge
    submitted = String(answer).trim();
    isCorrect = checkObjectiveAnswer("judge", submitted, q.answer);
  }
  if (!submitted) return NextResponse.json({ ok: false, error: q.type === "multi" ? "请至少选择一个选项" : "请先作答" });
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