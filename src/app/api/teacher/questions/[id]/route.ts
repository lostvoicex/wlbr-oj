import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../../classes/route";

export async function DELETE(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const au = await requireTeacher(_request);
  if (!au)
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const { id } = await ctx.params;
  const store = getStore();
  const owned = await store.questionBelongsToTeacher(Number(id), au.id);
  if (!owned)
    return NextResponse.json({ ok: false, error: "无权操作该题目" }, { status: 403 });
  await store.deleteQuestion(Number(id));
  return NextResponse.json({ ok: true });
}