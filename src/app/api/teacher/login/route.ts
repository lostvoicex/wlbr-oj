import { NextRequest, NextResponse } from "next/server";
import { getStore, verifyPassword } from "@/lib/db";
import { signTeacherToken } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const { username, password } = await request.json();
  const store = getStore();
  const teacher = await store.getTeacherByUsername(String(username || "").trim());
  if (!teacher || !verifyPassword(String(password || ""), teacher.password_hash)) {
    return NextResponse.json({ ok: false, error: "用户名或密码不正确" }, { status: 401 });
  }
  if (!teacher.active) {
    return NextResponse.json({ ok: false, error: "该教师账号已被停用，请联系管理员" }, { status: 403 });
  }
  return NextResponse.json({
    ok: true,
    token: await signTeacherToken(teacher.id),
    teacher: { id: teacher.id, name: teacher.name, username: teacher.username },
  });
}