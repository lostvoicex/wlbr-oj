import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const phone = String(body.phone || "").trim();
  const studentName = String(body.studentName || "").trim();
  const classCode = String(body.classCode || "").trim();
  if (!phone || !studentName || !classCode) {
    return NextResponse.json({ ok: false, error: "请填写手机号、学生姓名和班级码" }, { status: 400 });
  }
  if (!/^1\d{10}$/.test(phone)) {
    return NextResponse.json({ ok: false, error: "手机号格式不正确" }, { status: 400 });
  }
  const store = getStore();
  const result = await store.bindParentPhone(phone, studentName, classCode);
  if (!result.ok) return NextResponse.json(result, { status: 400 });
  return NextResponse.json(result);
}
