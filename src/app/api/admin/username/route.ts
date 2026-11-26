import { NextRequest, NextResponse } from "next/server";
import { getStore, verifyPassword } from "@/lib/db";
import { authAdmin } from "@/lib/auth";

/**
 * 管理员修改自己的登录用户名。
 * 需通过当前密码确认；用户名在管理员账号中保持唯一。
 */
export async function POST(request: NextRequest) {
  try {
    const admin = await authAdmin(request);
    if (!admin) {
      return NextResponse.json({ ok: false, error: "未授权，请重新登录" }, { status: 401 });
    }
    const body = await request.json().catch(() => ({}));
    const newUsername = String(body.newUsername ?? "").trim();
    const password = String(body.password ?? "");
    if (!newUsername || !password) {
      return NextResponse.json({ ok: false, error: "请输入新用户名和当前密码" });
    }
    if (newUsername.length < 2 || newUsername.length > 20 || /\s/.test(newUsername)) {
      return NextResponse.json({ ok: false, error: "用户名需为 2-20 个字符，且不能包含空格" });
    }

    const store = getStore();
    const row = await store.getAdminById(admin.id);
    if (!row || !verifyPassword(password, row.password_hash)) {
      return NextResponse.json({ ok: false, error: "当前密码不正确" }, { status: 400 });
    }
    if (newUsername === row.username) {
      return NextResponse.json({ ok: false, error: "新用户名与当前用户名相同" });
    }
    const existing = await store.getAdminByUsername(newUsername);
    if (existing && Number(existing.id) !== admin.id) {
      return NextResponse.json({ ok: false, error: "该用户名已被占用" }, { status: 409 });
    }

    await store.setAdminUsername(admin.id, newUsername);
    return NextResponse.json({
      ok: true,
      username: newUsername,
      message: "用户名修改成功，下次登录请使用新用户名",
    });
  } catch (e) {
    if ((e as { code?: string })?.code === "23505") {
      return NextResponse.json({ ok: false, error: "该用户名已被占用" }, { status: 409 });
    }
    return NextResponse.json({ ok: false, error: "修改失败，请稍后再试" }, { status: 500 });
  }
}
