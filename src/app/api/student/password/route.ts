import { NextRequest, NextResponse } from "next/server";
import { getStore, hashPassword, verifyPassword } from "@/lib/db";
import { extractToken, verifyToken } from "@/lib/auth";

/**
 * 学生修改自己的登录密码。
 * 直接从学生 token 取 sid（无需前端传 studentId，天然防改他人）。
 * 校验旧密码 → 设置新密码（至少 6 位）。
 */
export async function POST(request: NextRequest) {
  try {
    const payload = await verifyToken(extractToken(request), "student");
    if (!payload?.sid) {
      return NextResponse.json({ ok: false, error: "未授权，请重新登录" }, { status: 401 });
    }
    const studentId = Number(payload.sid);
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
    const student = await store.getStudent(studentId);
    if (!student || !verifyPassword(oldPassword, student.password)) {
      return NextResponse.json({ ok: false, error: "原密码不正确" }, { status: 400 });
    }
    await store.setStudentPassword(studentId, hashPassword(newPassword));
    return NextResponse.json({ ok: true, message: "密码修改成功" });
  } catch (e) {
    return NextResponse.json({ ok: false, error: "修改失败，请稍后再试" }, { status: 500 });
  }
}
