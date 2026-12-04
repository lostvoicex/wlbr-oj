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
  const store = getStore();
  const code = String(request.nextUrl.searchParams.get("code") || "").trim().toUpperCase();
  const phone = String(request.nextUrl.searchParams.get("phone") || "").trim();
  const rangeParam = String(request.nextUrl.searchParams.get("range") || "").trim();
  const days = rangeParam === "7" ? 7 : rangeParam === "30" ? 30 : undefined;

  // 手机号查询：已绑定手机的家长可直接用手机号查看报告
  if (phone) {
    if (!/^1\d{10}$/.test(phone)) {
      return NextResponse.json({ ok: false, error: "手机号格式不正确" }, { status: 400 });
    }
    const sid = await store.findStudentByPhone(phone);
    if (!sid) return NextResponse.json({ ok: false, error: "该手机号尚未绑定学生，请先绑定或使用报告码查询" }, { status: 404 });
    const report = await store.parentReportByStudentId(sid, days);
    if (!report) return NextResponse.json({ ok: false, error: "报告生成失败，请稍后重试" }, { status: 500 });
    return NextResponse.json({ ok: true, report });
  }

  // 报告码查询
  if (!/^[A-Z2-9]{10}$/.test(code)) {
    return NextResponse.json({ ok: false, error: "请输入老师发放的 10 位家长报告码" }, { status: 400 });
  }
  const report = await store.parentReport(code, days);
  if (!report) return NextResponse.json({ ok: false, error: "报告码不正确，请向老师确认" }, { status: 404 });
  return NextResponse.json({ ok: true, report });
}
