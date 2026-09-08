import { NextResponse } from "next/server";
import { getStore, hashPassword } from "@/lib/db";
import { authAdmin } from "@/lib/auth";

export async function GET(request: Request) {
  const au = await authAdmin(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  try {
    const store = getStore();
    const teachers = await store.listTeachers();
    return NextResponse.json({ ok: true, teachers });
  } catch (e) {
    return NextResponse.json({ ok: false, error: "加载失败，请稍后再试" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const au = await authAdmin(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body.name ?? "").trim();
    const username = String(body.username ?? "").trim();
    const password = String(body.password ?? "");
    if (!name || !username || !password) {
      return NextResponse.json({ ok: false, error: "请完整填写教师姓名、登录用户名和初始密码" });
    }
    if (password.length < 6) {
      return NextResponse.json({ ok: false, error: "初始密码至少 6 位" });
    }
    const store = getStore();
    const taken = await store.getTeacherByUsername(username);
    if (taken) return NextResponse.json({ ok: false, error: "该登录用户名已被占用" });
    const id = await store.createTeacher(name, username, hashPassword(password));
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    return NextResponse.json({ ok: false, error: "创建失败，请稍后再试" }, { status: 500 });
  }
}