import { NextResponse } from "next/server";
import { getStore, verifyPassword } from "@/lib/db";
import { signAdminToken } from "@/lib/auth";
import { rateLimit, clientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const rl = rateLimit(`login:admin:${clientIp(request)}`, 10, 60_000);
    if (!rl.ok) {
      return NextResponse.json({ ok: false, error: `尝试太频繁啦，请 ${rl.retryAfterSec} 秒后再试` }, { status: 429 });
    }
    const body = await request.json().catch(() => ({}));
    const username = String(body.username ?? "").trim();
    const password = String(body.password ?? "");
    if (!username || !password) {
      return NextResponse.json({ ok: false, error: "请输入用户名和密码" });
    }
    const store = getStore();
    const admin = await store.getAdminByUsername(username);
    if (!admin || !verifyPassword(password, admin.password_hash)) {
      return NextResponse.json({ ok: false, error: "用户名或密码不正确" }, { status: 401 });
    }
    const token = await signAdminToken(admin.id);
    const response = NextResponse.json({ ok: true, token, username: admin.username });
    response.cookies.set("oj_token", token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 24 * 60 * 60,
    });
    return response;
  } catch (e) {
    return NextResponse.json({ ok: false, error: "登录失败，请稍后再试" }, { status: 500 });
  }
}