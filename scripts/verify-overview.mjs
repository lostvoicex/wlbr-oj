// 验证 adminOverview / adminTeacherDetail 统计口径（.mjs 不在 ts-check 范围，经 tsx 运行）
// 用法：tsx scripts/verify-overview.mjs
import * as dbmod from "../src/lib/db";
const mod = dbmod;
const getStore = mod.getStore || mod.default?.getStore || mod.module?.["getStore"];

(async () => {
  const store = await getStore();
  const pool = store.pool;

  const overview = await store.adminOverview();
  console.log("adminOverview() =>");
  console.log(JSON.stringify(overview, null, 2));

  const q = async (s, a = []) => (await pool.query(s, a)).rows;
  const n1 = (await q("SELECT COUNT(*)::int c FROM teachers"))[0].c;
  const classes = (await q("SELECT COUNT(*)::int c FROM classes"))[0].c;
  const students = (await q("SELECT COUNT(*)::int c FROM students"))[0].c;
  const qActive = (await q("SELECT COUNT(*)::int c FROM questions WHERE status='active'"))[0].c;
  const submissions = (await q("SELECT COUNT(*)::int c FROM submissions"))[0].c;
  const assignments = (await q("SELECT COUNT(*)::int c FROM assignments"))[0].c;
  const activeAssignments = (
    await q("SELECT COUNT(*)::int c FROM assignments WHERE ended=false AND (deadline IS NULL OR deadline > now())")
  )[0].c;
  const activeToday = (
    await q("SELECT COUNT(DISTINCT student_id)::int c FROM submissions WHERE created_at >= now()::date")
  )[0].c;
  const activeWeek = (
    await q(
      "SELECT COUNT(DISTINCT student_id)::int c FROM submissions WHERE created_at >= now() - interval '7 days'"
    )
  )[0].c;

  const expected = { n1, classes, students, qActive, submissions, assignments, activeAssignments, activeToday, activeWeek };
  console.log("raw counts =>", JSON.stringify(expected));

  const checks = [
    ["teacherCount", overview.teacherCount, n1],
    ["classCount", overview.classCount, classes],
    ["studentCount", overview.studentCount, students],
    ["questionCount", overview.questionCount, qActive],
    ["totalSubmissions", overview.totalSubmissions, submissions],
    ["totalAssignments", overview.totalAssignments, assignments],
    ["activeAssignments", overview.activeAssignments, activeAssignments],
    ["activeToday", overview.activeToday, activeToday],
    ["activeWeek", overview.activeWeek, activeWeek],
  ];
  let fails = 0;
  for (const [k, got, exp] of checks) {
    const ok = got === exp;
    if (!ok) fails++;
    console.log(`${ok ? "PASS" : "FAIL ✗"}  ${k}: got=${got} expected=${exp}`);
  }

  // teacher detail 口径一致性：与 roster 交叉核对
  const roster = await store.adminTeacherRoster();
  for (const t of roster || []) {
    const detail = await store.adminTeacherDetail(t.id);
    const c1 = (detail.classes || []).length === t.classCount;
    const totalStu = (detail.classes || []).reduce((s, c) => s + (c.studentCount || 0), 0);
    const c2 = totalStu === t.studentCount;
    const c3 = (detail.questions || []).length === t.questionCount;
    const ok = c1 && c2 && c3;
    if (!ok) fails++;
    console.log(`${ok ? "PASS" : "FAIL ✗"}  teacher#${t.id} classes=${detail.classes.length}(roster ${t.classCount}) stu=${totalStu}(${t.studentCount}) questions=${detail.questions.length}(${t.questionCount})`);
  }

  console.log(fails === 0 ? "ALL PASS" : `FAILS=${fails}`);
  process.exit(fails === 0 ? 0 : 1);
})().catch((e) => { console.error("FATAL", e); process.exit(1); });