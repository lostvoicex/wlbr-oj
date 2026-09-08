import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../../classes/route";

export async function GET(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  if (!(await requireTeacher(_request)))
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const { id } = await ctx.params;
  const store = getStore();
  const students = await store.classStats(Number(id));
  const solvedStudents = students.filter((s) => s.accuracy >= 60).length;
  return NextResponse.json({
    ok: true,
    className: await store.getClassName(Number(id)),
    students,
    summary: {
      total: students.length,
      allSolved: students.filter((s) => s.totalProblem > 0).length,
      solvedStudents,
    },
  });
}