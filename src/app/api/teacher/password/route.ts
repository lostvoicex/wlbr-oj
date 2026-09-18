import { NextRequest, NextResponse } from "next/server";
import { getStore, hashPassword, verifyPassword } from "@/lib/db";
import { authTeacher } from "@/lib/auth";

/**
 * 教师修改自己的登录密码。
 * 校验旧密码 → 设置新密码（至少 6 位）。
 */
export async function POST(request: NextRequest) {
  try {
    const teacher = await authTeacher(request);
    if (!teacher) {
      return NextResponse.json({ ok: false, error: "未授权，请重新登录" }, { status: 401 });
    }
    const body = await request.json().catch(() => ({}));
    const oldPassword = String(body.oldPassword ?? "");
    const newPassword = String(body.newPassword ?? "");
    if (!oldPassword || !newPassword) {
      return NextResponse.json({ ok: false, error: "请输入原密码和新密码" });
    }
    if (newPassword.length < 6) {
      return NextResponse.json({ ok: false, error: "新密码至少 6 位" });
    }
    if (oldPassword === newPassword) {
      return NextResponse.json({ ok: false, error: "新密码不能与原密码相同" });
    }
    const store = getStore();
    const row = await store.getTeacher(teacher.id);
    if (!row || !verifyPassword(oldPassword, row.password_hash)) {
      return NextResponse.json({ ok: false, error: "原密码不正确" }, { status: 400 });
    }
    await store.setTeacherPassword(teacher.id, hashPassword(newPassword));
    return NextResponse.json({ ok: true, message: "密码修改成功" });
  } catch (e) {
    return NextResponse.json({ ok: false, error: "修改失败，请稍后再试" }, { status: 500 });
  }
}