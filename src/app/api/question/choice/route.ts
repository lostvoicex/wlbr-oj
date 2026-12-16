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

  // 数据库答案格式不统一：可能存字母(A) 也可能存选项文本(重复执行)
  // 前端提交格式也不统一：单选发字母(A) 多选发字母数组 判断发(true/false)
  // 策略：统一归一化为大写字母(A/B/C) 再比较
  const opts = q.options || [];

  // 将任意值转换为选项字母 (A/B/C/D)，如果不能转换则返回原值大写
  const toLetter = (val: string): string => {
    const v = val.trim().toUpperCase();
    if (/^[A-Z]$/.test(v)) return v; // 已经是字母
    // 尝试匹配 options 文本
    for (let i = 0; i < opts.length; i++) {
      if (String(opts[i]).trim().toUpperCase() === v) return String.fromCharCode(65 + i);
    }
    return v;
  };

  let submitted: string;
  let isCorrect: boolean;
  if (q.type === "multi") {
    // 提交的是字母数组如 ["A","C"] 或字符串 "A,C"
    const submittedArr = Array.isArray(answer) ? answer : String(answer).split(/[,，、|]/);
    const submittedLetters = submittedArr.map((a: string) => toLetter(String(a))).filter(Boolean).sort().join(",");
    // 数据库答案可能是 "A,C" 或 "选项1|选项2"
    const expectedLetters = q.answer.split(/[,，、|]/).map((a: string) => toLetter(a)).filter(Boolean).sort().join(",");
    submitted = submittedLetters;
    isCorrect = submittedLetters === expectedLetters;
  } else if (q.type === "choice") {
    const raw = String(answer).trim();
    submitted = raw;
    // 统一转为字母比较
    const submittedLetter = toLetter(raw);
    const expectedLetter = toLetter(q.answer);
    // 字母直接比，文本也兜底比
    isCorrect = submittedLetter === expectedLetter ||
                raw.trim().toUpperCase() === q.answer.trim().toUpperCase();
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