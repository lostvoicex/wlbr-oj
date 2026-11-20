import { NextRequest, NextResponse } from "next/server";
import { getStore, canStudentSeeQuestion } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";
import { runProgramOnce } from "@/lib/judge";

// 「我来动手试试」：用学生手动输入的标准输入运行一次，返回真实输出（不判 AC/WA）
export async function POST(request: NextRequest) {
  const { studentId, questionId, code, language, stdin } = await request.json();
  if (!studentId || !questionId || typeof code !== "string") {
    return NextResponse.json({ ok: false, error: "参数不完整" });
  }
  if (!(await requireStudentAuth(request, Number(studentId))))
    return NextResponse.json(
      { ok: false, error: "登录已失效，请重新登录" },
      { status: 401 }
    );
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

  const out = await runProgramOnce({
    language: lang,
    code,
    stdin: typeof stdin === "string" ? stdin : "",
    timeLimitMs: q.time_limit_ms,
    memoryLimitMb: q.memory_limit_mb,
  });

  return NextResponse.json({
    ok: true,
    status: out.status,
    stdout: out.stdout,
    stderr: out.stderr,
    detail: out.detail,
    timeUsedMs: out.timeUsedMs,
  });
}