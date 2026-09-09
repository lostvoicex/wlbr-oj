import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { authAdmin } from "@/lib/auth";

/** 教师下钻（只读）：该教师的班级列表 + 题目列表 */
export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const au = await authAdmin(_request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  try {
    const { id } = await ctx.params;
    const detail = await getStore().adminTeacherDetail(Number(id));
    if (!detail) return NextResponse.json({ ok: false, error: "教师不存在" }, { status: 404 });
    return NextResponse.json({ ok: true, ...detail });
  } catch (e) {
    console.error("[adminTeacherDetail]", (e as Error)?.stack ?? e);
    return NextResponse.json({ ok: false, error: "加载失败，请稍后再试" }, { status: 500 });
  }
}