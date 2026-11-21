import { NextRequest, NextResponse } from "next/server";
import { tutorTurn } from "@/lib/tutor";
import { getForwardHeaders } from "@/lib/forward";
import { LlmError } from "@/lib/llm";
import { canStudentSeeQuestion } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    // 学生端无 token、靠 studentId 会话鉴权（POST 时 studentId 在 body，不在 query）
    const studentId = Number(body.studentId || 0);
    if (!(await requireStudentAuth(request, studentId)))
      return NextResponse.json({ ok: false, code: "NO_ACCESS", reply: "登录已失效，请重新登录。", level: body.level, history: [] }, { status: 401 });
    const rl = rateLimit(`llm:tutor:${studentId}`, 20, 60_000);
    if (!rl.ok)
      return NextResponse.json({ ok: false, code: "RATE_LIMIT", reply: `问得太快啦，休息 ${rl.retryAfterSec} 秒再继续～`, level: body.level, history: [] }, { status: 429 });
    if (!(await canStudentSeeQuestion(studentId, Number(body.questionId)))) {
      return NextResponse.json({ ok: false, code: "NO_ACCESS", reply: "这道题好像不在你的习题册里。", level: body.level, history: [] }, { status: 200 });
    }
    const headers = getForwardHeaders(request.headers);
    const out = await tutorTurn({
      studentId: Number(body.studentId),
      questionId: Number(body.questionId),
      message: body.message ?? "",
      judgeResult: body.judgeResult,
      judgeDetail: body.judgeDetail,
      headers,
    });
    return NextResponse.json({ ok: true, ...out });
  } catch (e) {
    // 上游 LLM 错误归一化为结构化友好提示，不抛裸 500
    if (e instanceof LlmError) {
      if (e.kind === "billing") {
        return NextResponse.json(
          {
            ok: false,
            code: "LLM_BILLING",
            reply:
              "助教今天请假啦（AI 服务欠费或额度已用完），请告诉老师检查一下 AI 配置或充值，一会儿再来找我哦～",
            level: undefined,
            history: [],
          },
          { status: 200 },
        );
      }
      if (e.kind === "unavailable") {
        return NextResponse.json(
          {
            ok: false,
            code: "LLM_UNAVAILABLE",
            reply:
              "助教还没准备好（AI 未配置或暂时连不上），请先告诉老师检查 AI 配置；你也可以先看看题目的解析提示～",
            level: undefined,
            history: [],
          },
          { status: 200 },
        );
      }
      return NextResponse.json(
        {
          ok: false,
          code: "LLM_ERROR",
          reply:
            "助教刚刚打了个小盹儿没听清，能再点一次吗？如果一直这样，请告诉老师检查 AI 服务～",
          level: undefined,
          history: [],
        },
        { status: 200 },
      );
    }
    // 其它服务端错误：记录真实堆栈便于排障，返回结构化 JSON，不让前端 .json() 崩
    console.error("[tutor] unhandled error:", e);
    return NextResponse.json(
      { ok: false, code: "INTERNAL", error: "服务开小差了，请稍后重试" },
      { status: 500 },
    );
  }
}

export const runtime = "nodejs";
export const maxDuration = 120;
