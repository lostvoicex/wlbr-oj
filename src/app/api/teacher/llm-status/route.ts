import { NextRequest, NextResponse } from "next/server";
import { probeLLM } from "@/lib/llm";
import { getForwardHeaders } from "@/lib/forward";
import { requireTeacher } from "../classes/route";

export async function GET(request: NextRequest) {
  if (!(await requireTeacher(request))) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }

  const probe = await probeLLM(getForwardHeaders(request.headers));
  return NextResponse.json({
    ok: probe.ok,
    // 可用状态
    available: probe.ok,
    // 欠费/余额不足
    billingIssue: !probe.ok && probe.kind === "billing",
    // 未配置/鉴权失败
    unconfigured: !probe.ok && probe.kind === "unavailable",
    mode: probe.mode,
    model: probe.model,
    error: probe.ok ? undefined : probe.message,
  });
}
