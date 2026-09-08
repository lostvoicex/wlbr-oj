import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../route";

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