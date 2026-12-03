import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { authAdmin } from "@/lib/auth";

/** 删除题目（管理员） */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const au = await authAdmin(request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  try {
    const { id } = await params;
    const qid = Number(id);
    if (!qid) return NextResponse.json({ ok: false, error: "无效的题目 ID" });
    await getStore().deleteQuestion(qid);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: "删除失败，请稍后再试" }, { status: 500 });
  }
}