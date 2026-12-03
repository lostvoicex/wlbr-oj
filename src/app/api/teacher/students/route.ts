import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { requireTeacher } from "../classes/route";

/**
 * GET /api/teacher/students?classId=xxx&search=xxx
 * 返回该教师名下（可按 classId 过滤）的所有学生档案聚合数据
 * 用于"学生档案"页面表格：搜索、筛选、强弱项标签、班级排名、导出
 */
export async function GET(request: NextRequest) {
  const auth = await requireTeacher(request);
  if (!auth) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const classId = searchParams.get("classId") ? Number(searchParams.get("classId")) : null;
  const search = searchParams.get("search")?.trim() || "";

  const store = getStore();

  // 先获取该教师的所有班级
  const classes = await store.listClassesByTeacher(auth.id);
  const classIds = classes.map((c) => c.id);

  if (classIds.length === 0) {
    return NextResponse.json({ ok: true, students: [], classes: [] });
  }

  // 如果指定了 classId，验证权限
  let targetClassIds = classIds;
  if (classId && classIds.includes(classId)) {
    targetClassIds = [classId];
  } else if (classId && !classIds.includes(classId)) {
    return NextResponse.json({ ok: false, error: "无权查看该班级" }, { status: 403 });
  }

  const allStudents: any[] = [];

  for (const cid of targetClassIds) {
    const students = await store.studentsByClass(cid);
    const className = await store.getClassName(cid);

    for (const s of students) {
      // 搜索过滤（姓名模糊匹配）
      if (search && !s.name.includes(search)) continue;

      // 学情统计
      const stats = await store.studentStats(s.id);

      // 知识点掌握情况（取前 5 个最薄弱/最强项）
      const kpR = await store.pool.query(
        `SELECT ${require("@/lib/db").kpNorm("q.knowledge_point")} AS kp,
                COUNT(*)::int total, COALESCE(SUM(r.is_correct),0)::int correct
         FROM submissions r JOIN questions q ON r.question_id=q.id
         WHERE r.student_id=$1
         GROUP BY kp
         HAVING COUNT(*) >= 2
         ORDER BY (COALESCE(SUM(r.is_correct),0)::float / COUNT(*)) ASC, COUNT(*) DESC
         LIMIT 5`,
        [s.id],
      );

      const weakPoints = kpR.rows
        .filter((r: any) => r.correct / r.total < 0.6)
        .map((r: any) => ({ kp: r.kp, accuracy: Math.round((r.correct / r.total) * 100), total: r.total }));

      const strongPoints = kpR.rows
        .filter((r: any) => r.correct / r.total >= 0.8 && r.total >= 3)
        .map((r: any) => ({ kp: r.kp, accuracy: Math.round((r.correct / r.total) * 100), total: r.total }));

      // 班级排名（按正确率）
      const rankR = await store.pool.query(
        `SELECT s2.id,
                COUNT(*)::int total,
                COALESCE(SUM(r.is_correct),0)::int correct
         FROM students s2
         LEFT JOIN submissions r ON r.student_id=s2.id
         WHERE s2.class_id=$1
         GROUP BY s2.id
         ORDER BY CASE WHEN COUNT(*)=0 THEN 0 ELSE COALESCE(SUM(r.is_correct),0)::float/COUNT(*) END DESC`,
        [cid],
      );

      const rankList = rankR.rows.map((row: any, idx: number) => ({
        id: Number(row.id),
        total: Number(row.total),
        correct: Number(row.correct),
        accuracy: Number(row.total) ? Math.round((Number(row.correct) / Number(row.total)) * 100) : 0,
      }));

      const myRank = rankList.findIndex((r) => r.id === s.id) + 1;

      // 最后活跃时间
      const lastActiveR = await store.pool.query(
        `SELECT MAX(created_at) AS last_active FROM submissions WHERE student_id=$1`,
        [s.id],
      );

      allStudents.push({
        id: s.id,
        name: s.name,
        classId: cid,
        className,
        totalProblem: stats.total,
        correct: stats.correct,
        accuracy: stats.total ? Math.round((stats.correct / stats.total) * 100) : 0,
        done: stats.done,
        byType: stats.byType,
        byDifficulty: stats.byDifficulty,
        weakPoints: weakPoints.slice(0, 3),
        strongPoints: strongPoints.slice(0, 3),
        rank: myRank || null,
        totalInClass: rankList.length,
        lastActive: lastActiveR.rows[0]?.last_active || null,
      });
    }
  }

  // 按正确率倒序、再按提交数倒序
  allStudents.sort((a, b) => b.accuracy - a.accuracy || b.totalProblem - a.totalProblem);

  return NextResponse.json({
    ok: true,
    students: allStudents,
    classes: classes.map((c) => ({ id: c.id, name: c.name })),
  });
}