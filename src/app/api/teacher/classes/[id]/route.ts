import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../route";

export async function PATCH(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const teacher = await requireTeacher(request);
  if (!teacher)
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const { id } = await ctx.params;
  const cid = Number(id);
  const store = getStore();
  if (!(await store.classBelongsToTeacher(cid, teacher.id)))
    return NextResponse.json({ ok: false, error: "无权操作该班级" }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  let code = String(body.code ?? "").trim();
  if (code) {
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json({ ok: false, error: "班级码需为 6 位纯数字" }, { status: 400 });
    }
    const exists = await store.classByCode(code);
    if (exists && Number(exists.id) !== cid) {
      return NextResponse.json({ ok: false, error: "该班级码已被使用，请换一个" }, { status: 409 });
    }
  } else {
    code = await store.genClassCode();
  }
  await store.updateClass(cid, { code });
  return NextResponse.json({ ok: true, code });
}

export async function DELETE(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const teacher = await requireTeacher(_request);
  if (!teacher)
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const { id } = await ctx.params;
  const cid = Number(id);
  if (!(await getStore().classBelongsToTeacher(cid, teacher.id)))
    return NextResponse.json({ ok: false, error: "无权操作该班级" }, { status: 403 });
  await getStore().deleteClass(cid);
  return NextResponse.json({ ok: true });
}