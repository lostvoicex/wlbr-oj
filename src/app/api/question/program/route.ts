import { NextRequest, NextResponse } from "next/server";
import { getStore, canStudentSeeQuestion, type TestCase } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";
import { judgeProgram } from "@/lib/judge";

export async function POST(request: NextRequest) {
  const { studentId, questionId, code, language, assignmentId } = await request.json();
  if (!studentId || !questionId || typeof code !== "string") {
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
  if (q.type !== "program") {
    return NextResponse.json({ ok: false, error: "不是编程题" });
  }
  const lang = language === "python" ? "python" : "cpp";
  if (assignmentId) {
    const allowed = await store.studentCanAccessAssignment(Number(studentId), Number(assignmentId));
    const items = allowed ? await store.getAssignmentItems(Number(assignmentId)) : [];
    if (!allowed || !items.includes(Number(questionId))) {
      return NextResponse.json({ ok: false, error: "任务尚未发布、已结束或不包含该题" }, { status: 403 });
    }
  }

  const out = await judgeProgram({
    language: lang,
    code,
    testCases: (q.test_cases ?? []) as TestCase[],
    timeLimitMs: q.time_limit_ms,
    memoryLimitMb: q.memory_limit_mb,
  });

  const isCorrect = out.status === "AC";
  await store.addRecord({
    student_id: Number(studentId),
    question_id: Number(questionId),
    type: "program",
    submitted: code,
    result: out.status,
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
    status: out.status,
    correct: isCorrect,
    message:
      out.status === "AC"
        ? "太棒了！全部用例通过 🎉"
        : out.status === "CE"
          ? "编译没通过，看看下面的报错吧"
          : out.status === "TLE"
            ? "运行超时了，试试让程序更快一点"
            : out.status === "RE"
              ? "程序运行出错啦"
              : "答案不对，再检查一下",
    detail: out.detail,
    expectedOutput: out.expectedOutput,
    actualOutput: out.actualOutput,
    failedCaseIndex: out.failedCaseIndex,
    caseResults: out.caseResults,
    timeUsedMs: out.timeUsedMs,
  });
}