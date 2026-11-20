import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../../classes/route";

// 学情分析：按 月/季/年/全部 统计班级学生的知识点掌握情况、薄弱点推荐、学习进度
export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const teacher = await requireTeacher(request);
  if (!teacher)
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const { id } = await ctx.params;
  const store = getStore();
  const cid = Number(id);
  if (!Number.isFinite(cid))
    return NextResponse.json({ ok: false, error: "参数不完整" }, { status: 400 });
  if (!(await store.classBelongsToTeacher(cid, teacher.id)))
    return NextResponse.json({ ok: false, error: "无权查看该班级" }, { status: 403 });

  const sp = request.nextUrl.searchParams;
  const raw = sp.get("period") || "all";
  const period = (["month", "quarter", "year", "all"] as const).includes(raw as any)
    ? (raw as "month" | "quarter" | "year" | "all")
    : "all";

  const data = await store.learningAnalytics(cid, period);
  return NextResponse.json({ ok: true, ...data });
}
