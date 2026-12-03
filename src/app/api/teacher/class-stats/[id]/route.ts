import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../../classes/route";

/**
 * GET /api/teacher/class-stats/[id]?range=7d|30d|90d|all
 * 返回学情分析页面所需的完整统计数据
 */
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
  const raw = sp.get("range") || "30d";
  const periodMap: Record<string, "month" | "quarter" | "year" | "all"> = {
    "7d": "month",
    "30d": "month",
    "90d": "quarter",
    "all": "all",
  };
  const period = periodMap[raw] || "month";

  const data = await store.learningAnalytics(cid, period);

  // 转换为前端期望的格式
  const students = data.students || [];
  const totalStudents = students.length;
  const activeStudents = students.filter((s: any) => s.total > 0).length;
  const totalSubmissions = students.reduce((sum: number, s: any) => sum + s.total, 0);
  const totalCorrect = students.reduce((sum: number, s: any) => sum + s.correct, 0);
  const avgAccuracy = totalSubmissions > 0 ? Math.round((totalCorrect / totalSubmissions) * 100) : 0;

  // 按日期聚合提交趋势
  const submissionsByDate = data.submissionsByDate || [];

  // 正确率分布
  const accuracyDistribution = [
    { range: "0-19%", count: students.filter((s: any) => s.accuracy >= 0 && s.accuracy < 20).length },
    { range: "20-39%", count: students.filter((s: any) => s.accuracy >= 20 && s.accuracy < 40).length },
    { range: "40-59%", count: students.filter((s: any) => s.accuracy >= 40 && s.accuracy < 60).length },
    { range: "60-79%", count: students.filter((s: any) => s.accuracy >= 60 && s.accuracy < 80).length },
    { range: "80-100%", count: students.filter((s: any) => s.accuracy >= 80).length },
  ];

  // 知识点掌握情况
  const knowledgePoints = data.knowledgePoints || [];

  // 优秀学生 TOP 5
  const topStudents = students
    .filter((s: any) => s.total > 0)
    .sort((a: any, b: any) => b.accuracy - a.accuracy || b.total - a.total)
    .slice(0, 5)
    .map((s: any) => ({ id: s.studentId, name: s.name, accuracy: s.accuracy, submissions: s.total }));

  // 需关注学生 TOP 5
  const strugglingStudents = students
    .filter((s: any) => s.total > 0)
    .sort((a: any, b: any) => a.accuracy - b.accuracy || a.total - b.total)
    .slice(0, 5)
    .map((s: any) => ({ id: s.studentId, name: s.name, accuracy: s.accuracy, submissions: s.total }));

  return NextResponse.json({
    ok: true,
    stats: {
      classId: cid,
      className: data.className,
      totalStudents,
      activeStudents,
      totalSubmissions,
      avgAccuracy,
      submissionsByDate,
      accuracyDistribution,
      knowledgePoints,
      topStudents,
      strugglingStudents,
    },
  });
}