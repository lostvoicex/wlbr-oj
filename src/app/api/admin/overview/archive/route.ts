import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { authAdmin } from "@/lib/auth";

export const runtime = "nodejs";

/**
 * 管理员只读：教学记录（出题+布置）时间线，可按 teacherId 过滤（不传=全平台）
 */
export async function GET(_request: NextRequest) {
  const au = await authAdmin(_request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });

  const url = new URL(_request.url);
  const raw = url.searchParams.get("teacherId");
  const teacherId = raw && /^\d+$/.test(raw) ? Number(raw) : undefined;

  const data = await getStore().adminArchive(teacherId);
  return NextResponse.json({ ok: true, ...data });
}