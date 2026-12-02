import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireStudentAuth } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const studentId = Number(req.nextUrl.searchParams.get("studentId") || "0");
  if (!studentId || !(await requireStudentAuth(req, studentId)))
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const giftId = Number(body.giftId);
  if (!giftId) return NextResponse.json({ ok: false, error: "请选择礼品" }, { status: 400 });
  const store = getStore();
  const result = await store.redeemGift(studentId, giftId);
  if (!result.ok) return NextResponse.json(result, { status: 400 });
  return NextResponse.json(result);
}
