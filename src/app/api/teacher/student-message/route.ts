import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { authTeacher } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const teacher = await authTeacher(request);
  if (!teacher) {
    return NextResponse.json({ ok: false, error: "未登录或登录已失效" }, { status: 401 });
  }
  const studentId = Number(request.nextUrl.searchParams.get("studentId"));
  if (!studentId) {
    return NextResponse.json({ ok: false, error: "缺少学生 ID" });
  }
  const store = getStore();
  const message = await store.getTeacherMessage(studentId);
  return NextResponse.json({ ok: true, message });
}

export async function POST(request: NextRequest) {
  const teacher = await authTeacher(request);
  if (!teacher) {
    return NextResponse.json({ ok: false, error: "未登录或登录已失效" }, { status: 401 });
  }
  const { studentId, message } = await request.json();
  if (!studentId || typeof message !== "string") {
    return NextResponse.json({ ok: false, error: "参数不完整" });
  }
  if (message.length > 500) {
    return NextResponse.json({ ok: false, error: "寄语不能超过 500 字" });
  }
  const store = getStore();
  await store.setTeacherMessage(Number(studentId), message);
  return NextResponse.json({ ok: true });
}
