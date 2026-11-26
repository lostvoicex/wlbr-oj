import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const ip = clientIp(request);
  const rl = rateLimit(`parent:report:${ip}`, 30, 60_000);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: `查询较频繁，请 ${rl.retryAfterSec} 秒后再试` }, { status: 429 });
  }
  const code = String(request.nextUrl.searchParams.get("code") || "").trim().toUpperCase();
  if (!/^[A-Z2-9]{10}$/.test(code)) {
    return NextResponse.json({ ok: false, error: "请输入老师发放的 10 位家长报告码" }, { status: 400 });
  }
  const report = await getStore().parentReport(code);
  if (!report) return NextResponse.json({ ok: false, error: "报告码不正确，请向老师确认" }, { status: 404 });
  return NextResponse.json({ ok: true, report });
}
