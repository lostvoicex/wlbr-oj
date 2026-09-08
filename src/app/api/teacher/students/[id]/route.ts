import { NextRequest, NextResponse } from "next/server";
import { getStore, hashPassword } from "@/lib/db";
import { requireTeacher } from "../../classes/route";

async function isOwnStudent(store: Awaited<ReturnType<typeof getStore>>, studentId: number, teacherId: number): Promise<boolean> {
  return (await store.teacherIdByStudent(studentId)) === teacherId;
}

export async function DELETE(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const teacher = await requireTeacher(_request);
  if (!teacher)
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const { id } = await ctx.params;
  const sid = Number(id);
  if (!(await isOwnStudent(getStore(), sid, teacher.id)))
    return NextResponse.json({ ok: false, error: "无权操作该学生" }, { status: 403 });
  await getStore().removeStudent(sid);
  return NextResponse.json({ ok: true });
}

export async function PATCH(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const teacher = await requireTeacher(_request);
  if (!teacher)
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const { id } = await ctx.params;
  const sid = Number(id);
  if (!(await isOwnStudent(getStore(), sid, teacher.id)))
    return NextResponse.json({ ok: false, error: "无权操作该学生" }, { status: 403 });
  const body = await _request.json().catch(() => ({}));
  const password = String(body.password ?? "").trim();
  if (!password || password.length < 4)
    return NextResponse.json({ ok: false, error: "请输入至少 4 位的新密码" }, { status: 400 });
  const { hashPassword: hp } = { hashPassword } as unknown as { hashPassword: typeof hashPassword };
  await getStore().setStudentPassword(sid, await hashPassword(password));
  return NextResponse.json({ ok: true });
}