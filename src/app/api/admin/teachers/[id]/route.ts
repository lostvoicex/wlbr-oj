import { NextResponse } from "next/server";
import { getStore, hashPassword } from "@/lib/db";
import { authAdmin } from "@/lib/auth";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const au = await authAdmin(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  try {
    const { id } = await params;
    const tid = Number(id);
    const body = await request.json().catch(() => ({}));
    const store = getStore();
    const teacher = await store.getTeacher(tid);
    if (!teacher) return NextResponse.json({ ok: false, error: "教师不存在" }, { status: 404 });

    // 重置密码
    if (typeof body.password === "string" && body.password.length > 0) {
      if (body.password.length < 6) return NextResponse.json({ ok: false, error: "密码至少 6 位" });
      await store.setTeacherPassword(tid, hashPassword(body.password));
    }
    // 停用 / 启用
    if (typeof body.active === "boolean") {
      await store.setTeacherActive(tid, body.active);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: "操作失败，请稍后再试" }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const au = await authAdmin(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  try {
    const { id } = await params;
    const tid = Number(id);
    const store = getStore();
    const teacher = await store.getTeacher(tid);
    if (!teacher) return NextResponse.json({ ok: false, error: "教师不存在" }, { status: 404 });
    await store.deleteTeacher(tid);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: "删除失败，请稍后再试" }, { status: 500 });
  }
}