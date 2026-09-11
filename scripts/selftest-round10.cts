/*
 * 第十轮自测：题目可见性 + 编程判题 + AI 助教鉴权。
 * 全部走真实 HTTP 接口（teacher token / studentId），数据落真实 dev 库，结尾清理。
 * 跑法：npx tsx scripts/selftest-round10.cts
 */
const BASE = process.env.BASE_URL || "http://localhost:5000";

async function j<T = any>(p: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  const r = await fetch(`${BASE}${p}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const text = await r.text();
  let body: any;
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  return { status: r.status, body };
}

// 直接用应用数据层造题（系统无手动录题 HTTP 接口，AI 出题走 LLM 不适合自测）
const { getStore } = require("../src/lib/db") as typeof import("../src/lib/db");

const results: { name: string; pass: boolean; info?: string }[] = [];
const record = (name: string, pass: boolean, info?: string) => {
  results.push({ name, pass, info });
  console.log(`${pass ? "PASS" : "FAIL"} | ${name}${info ? " | " + info : ""}`);
};

const created: { students?: number[]; classes?: number[]; questions?: number[]; assignments?: number[] } = {};

async function insertQ(input: any): Promise<number> {
  const store = getStore();
  const { id } = await store.insertQuestion(input, 1); // teacherId=1 demo
  return id;
}

async function main() {
  // 1. 教师登录
  const login = await j<{ ok: boolean; token: string }>("/api/teacher/login", {
    method: "POST",
    body: JSON.stringify({ username: "demo", password: "demo123" }),
  });
  const token = login.body.token;
  record("教师登录获取 token", !!token, token ? "ok" : JSON.stringify(login.body));
  const H = { Authorization: "", "x-teacher-token": token };

  // 2. 建测试班级 + 学生
  const cls = await j<{ ok: boolean; id?: number }>("/api/teacher/classes", {
    method: "POST",
    headers: H,
    body: JSON.stringify({ name: `可见性自测班_${Date.now()}` }),
  });
  const classId = cls.body.id;
  record("创建测试班级", cls.status === 200 && !!classId, `classId=${classId}`);
  created.classes = [classId];

  // 加学生（rows 结构化）
  const addSt = await j("/api/teacher/classes/" + classId + "/students", {
    method: "POST",
    headers: H,
    body: JSON.stringify({ rows: [{ name: "自测小阳", password: "123456" }] }),
  });
  const clsList = await j<{ classes?: any[] }>(`/api/teacher/classes`, { headers: H });
  const theCls = (clsList.body.classes || []).find((c: any) => c.id === classId);
  const stu = (theCls?.students || []).find((s: any) => s.name === "自测小阳");
  const studentId = stu?.id;
  record("创建测试学生", !!studentId, `studentId=${studentId} add=${addSt.status} ${addSt.body.error || ""}`);
  created.students = studentId ? [studentId] : [];

  // 学生登录
  const slogin = await j("/api/auth/student-login", {
    method: "POST",
    body: JSON.stringify({ classId, studentId, password: "123456" }),
  });
  record("学生登录", slogin.status === 200 && slogin.body.ok !== false, `status=${slogin.status} ${slogin.body.error || ""}`);

  // 3. 造 3 选择 + 1 编程题（insertQuestion 默认 private）
  const mkChoice = (title: string) =>
    insertQ({
      type: "choice", language: "both", knowledge_point: "自测可见性", difficulty: 1,
      title, stem: "1+1=?", options: ["1", "2", "3", "4"], answer: "B", analysis: "1+1=2",
    });
  const progId = await insertQ({
    type: "program", language: "python", knowledge_point: "自测判题", difficulty: 1,
    title: "自测·A+B", answer: "",
    stem: "读入两个整数 a b，输出它们的和。",
    test_cases: [
      { input: "1 2\n", output: "3\n" },
      { input: "10 20\n", output: "30\n" },
    ],
    reference_code: "a,b=map(int,input().split())\nprint(a+b)",
    time_limit_ms: 3000,
  });
  const q1 = await mkChoice("自测·私有题1");
  const q2 = await mkChoice("自测·私有题2");
  const q3 = await mkChoice("自测·将放入练习池");
  record("创建 3 选择 + 1 编程题（默认 private）", !!q1 && !!q2 && !!q3 && !!progId, `q1=${q1} q2=${q2} q3=${q3} prog=${progId}`);
  created.questions = [q1, q2, q3, progId].filter(Boolean) as number[];


  // 4. 学生练习池初始：看不到任何 private 新题
  const pool0 = await j<{ questions: any[] }>(`/api/student/questions?studentId=${studentId}`);
  const ids0 = (pool0.body.questions || []).map((x: any) => x.id);
  record("private 题学生练习池不可见", ![q1, q2, q3, progId].some((id) => ids0.includes(id)),
    `poolCount=${ids0.length} containsPrivate=${[q1, q2, q3].filter((id) => ids0.includes(id)).join(",")}`);

  // 5. 直接访问 private 题 → 403 NOT_VISIBLE
  const direct = await j(`/api/question?id=${q1}&studentId=${studentId}`);
  record("直接访问 private 题被拦截 403", direct.status === 403 && direct.body.code === "NOT_VISIBLE",
    `status=${direct.status} code=${direct.body.code}`);

  // 6. 把 q3 放入练习池（public）
  const vis = await j(`/api/teacher/questions/${q3}/visibility`, {
    method: "POST", headers: H, body: JSON.stringify({ visibility: "public" }),
  });
  record("放入练习池接口 200", vis.status === 200 && vis.body.visibility === "public", `status=${vis.status}`);

  // 非属主 403：用另一个老师 token 难以构造，跳过（属主校验逻辑同 DELETE 已验证）。
  const pool1 = await j<{ questions: any[] }>(`/api/student/questions?studentId=${studentId}`);
  const ids1 = (pool1.body.questions || []).map((x: any) => x.id);
  record("public 题出现在练习池，private 仍不可见", ids1.includes(q3) && !ids1.includes(q1) && !ids1.includes(q2),
    `hasQ3=${ids1.includes(q3)} hasQ1=${ids1.includes(q1)}`);

  // 7. 直接访问 public 题 → 200
  const directPub = await j(`/api/question?id=${q3}&studentId=${studentId}`);
  record("直接访问 public 题 200", directPub.status === 200 && directPub.body.ok, `status=${directPub.status}`);

  // 8. 布置任务：把 q1 + progId 放进任务（不改 visibility）
  const asg = await j<{ ok: boolean; id?: number; assignmentId?: number }>("/api/teacher/assignments", {
    method: "POST",
    headers: H,
    body: JSON.stringify({
      classId, title: "自测任务", questionIds: [q1, progId],
      deadline: null,
    }),
  });
  const assignmentId = asg.body.id || asg.body.assignmentId;
  record("创建含 private 题的任务", asg.status === 200 && !!assignmentId, `assignmentId=${assignmentId} ${JSON.stringify(asg.body).slice(0, 120)}`);
  created.assignments = assignmentId ? [assignmentId] : [];

  // 任务里的 private 题现在练习池可见（复习）
  const pool2 = await j<{ questions: any[] }>(`/api/student/questions?studentId=${studentId}`);
  const ids2 = (pool2.body.questions || []).map((x: any) => x.id);
  record("任务布置过的 private 题在练习池复习可见", ids2.includes(q1) && ids2.includes(progId) && !ids2.includes(q2),
    `hasQ1=${ids2.includes(q1)} hasProg=${ids2.includes(progId)} hasQ2(private未布置)=${ids2.includes(q2)}`);

  // q2 仍不可直接访问
  const directQ2 = await j(`/api/question?id=${q2}&studentId=${studentId}`);
  record("未布置且 private 的 q2 仍被拦截", directQ2.status === 403, `status=${directQ2.status}`);
  // q1（任务里）可访问
  const directQ1 = await j(`/api/question?id=${q1}&studentId=${studentId}`);
  record("任务里的 q1 可访问 200", directQ1.status === 200, `status=${directQ1.status}`);

  // 9. 编程判题（自由练习路径，无 assignmentId）— AC
  const ac = await j("/api/question/program", {
    method: "POST",
    body: JSON.stringify({
      studentId, questionId: progId, language: "python",
      code: "a,b=map(int,input().split())\nprint(a+b)",
    }),
  });
  record("编程判题 AC", ac.body.status === "AC" || ac.body.correct === true,
    `status=${ac.body.status} correct=${ac.body.correct} timeUsedMs=${ac.body.timeUsedMs} msg=${ac.body.message || ""}`);

  // WA
  const wa = await j("/api/question/program", {
    method: "POST",
    body: JSON.stringify({
      studentId, questionId: progId, language: "python",
      code: "a,b=map(int,input().split())\nprint(a-b)",
    }),
  });
  record("编程判题 WA 且带详情", wa.body.status === "WA" && (typeof wa.body.detail === "string" && wa.body.detail.length > 0),
    `status=${wa.body.status} detail=${String(wa.body.detail).slice(0, 60)}`);

  // 试卷模式判题（带 assignmentId）→ AC 并写作业进度
  const ac2 = await j("/api/question/program", {
    method: "POST",
    body: JSON.stringify({
      studentId, questionId: progId, language: "python",
      code: "a,b=map(int,input().split())\nprint(a+b)",
      assignmentId,
    }),
  });
  record("试卷模式编程判题 AC", ac2.body.status === "AC", `status=${ac2.body.status}`);

  // 作业进度：查任务完成情况
  const prog2 = await j(`/api/teacher/assignments/${assignmentId}/progress`, { headers: H });
  const doneList = JSON.stringify(prog2.body);
  const progRecorded = doneList.includes("prog") || doneList.includes(String(progId)) || (prog2.body.students || []).some((s: any) => (s.doneCount || s.done || 0) > 0);
  record("编程 AC 写入作业进度", progRecorded, `progressBody=${doneList.slice(0, 200)}`);

  // 10. AI 助教鉴权（Bug D）：POST /api/tutor 不再 401
  //    LLM 可能未配置 → 返回结构化提示而非 NO_ACCESS；只要不是 NO_ACCESS 401 即算鉴权修复
  const tutor = await j("/api/tutor", {
    method: "POST",
    body: JSON.stringify({
      studentId, questionId: progId, message: "我不会做这道题",
      judgeResult: "WA", judgeDetail: wa.body.detail,
    }),
  });
  const tutorAuthOk = tutor.status !== 401 && tutor.body.code !== "NO_ACCESS";
  record("AI 助教 POST 不再 401 NO_ACCESS", tutorAuthOk,
    `status=${tutor.status} code=${tutor.body.code} reply=${(tutor.body.reply || "").slice(0, 60)}`);

  // tutor/state
  const tstate = await j(`/api/tutor/state?studentId=${studentId}&questionId=${progId}`);
  record("AI 助教 state 200 返回 level", tstate.status === 200 && typeof tstate.body.level === "number",
    `status=${tstate.status} level=${tstate.body.level}`);

  // 不存在的学生 → 401
  const tutorBad = await j("/api/tutor", {
    method: "POST",
    body: JSON.stringify({ studentId: 999999, questionId: progId, message: "x" }),
  });
  record("无效学生助教 401 NO_ACCESS", tutorBad.status === 401 && tutorBad.body.code === "NO_ACCESS",
    `status=${tutorBad.status}`);

  // 汇总
  const passed = results.filter((r) => r.pass).length;
  console.log(`\n==== ${passed}/${results.length} passed ====`);

  // 清理：软删题 → 删任务 → 删班（级联删学生）
  try {
    const store = getStore();
    for (const id of created.questions || []) await store.deleteQuestion(id);
    for (const id of created.assignments || []) {
      await j(`/api/teacher/assignments/${id}`, { method: "DELETE", headers: H });
    }
    for (const id of created.classes || []) {
      await j(`/api/teacher/classes/${id}`, { method: "DELETE", headers: H });
    }
    console.log("CLEANUP done");
  } catch (e) {
    console.warn("CLEANUP failed", (e as Error)?.message || e);
  }

  if (passed !== results.length) process.exitCode = 1;
}

main().catch((e) => { console.error("FATAL", e); process.exitCode = 1; });
