import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { authAdmin } from "@/lib/auth";

/** 班级下钻（只读）：学生名单、做题进度与正确率、错题排行、班级整体正确率 */
export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const au = await authAdmin(_request);
  if (!au) return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  try {
    const { id } = await ctx.params;
    const res = await getStore().adminClassOverview(Number(id));
    if (!res) return NextResponse.json({ ok: false, error: "班级不存在" }, { status: 404 });
    return NextResponse.json({ ok: true, ...res });
  } catch (e) {
    return NextResponse.json({ ok: false, error: "加载失败，请稍后再试" }, { status: 500 });
  }
}