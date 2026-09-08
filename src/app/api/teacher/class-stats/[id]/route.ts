import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../../classes/route";

export async function GET(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const teacher = await requireTeacher(_request);
  if (!teacher)
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const { id } = await ctx.params;
  const store = getStore();
  const cid = Number(id);
  if (!(await store.classBelongsToTeacher(cid, teacher.id)))
    return NextResponse.json({ ok: false, error: "无权查看该班级" }, { status: 403 });
  const students = await store.classStats(cid);
  const solvedStudents = students.filter((s) => s.accuracy >= 60).length;
  return NextResponse.json({
    ok: true,
    className: await store.getClassName(cid),
    students,
    summary: {
      total: students.length,
      allSolved: students.filter((s) => s.totalProblem > 0).length,
      solvedStudents,
    },
  });
}