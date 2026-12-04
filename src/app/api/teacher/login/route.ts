import { NextRequest, NextResponse } from "next/server";
import { getStore, verifyPassword } from "@/lib/db";
import { signTeacherToken } from "@/lib/auth";
import { rateLimit, clientIp } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  const rl = rateLimit(`login:teacher:${clientIp(request)}`, 10, 60_000);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: `尝试太频繁啦，请 ${rl.retryAfterSec} 秒后再试` }, { status: 429 });
  }
  const { username, password } = await request.json();
  const store = getStore();
  const teacher = await store.getTeacherByUsername(String(username || "").trim());
  if (!teacher || !verifyPassword(String(password || ""), teacher.password_hash)) {
    return NextResponse.json({ ok: false, error: "用户名或密码不正确" }, { status: 401 });
  }
  if (!teacher.active) {
    return NextResponse.json({ ok: false, error: "该教师账号已被停用，请联系管理员" }, { status: 403 });
  }
  const token = await signTeacherToken(teacher.id);
  const response = NextResponse.json({
    ok: true,
    token,
    teacher: { id: teacher.id, name: teacher.name, username: teacher.username },
  });
  response.cookies.set("oj_token", token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 24 * 60 * 60,
  });
  return response;
}