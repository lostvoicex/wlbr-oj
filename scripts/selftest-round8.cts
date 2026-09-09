/*
 * 第八轮·数据安全自测：删题接口"同 id"场景复现。
 * 验证：DELETE /api/teacher/questions/<sid> 只会软删题目，绝不删除 id 相同的学生；
 *      DELETE /api/teacher/assignments/<id> 也不影响学生；空题库空态接口正常。
 *
 * 跑法：npx tsx scripts/selftest-round8.cts
 */
import pg from "pg";

const BASE = process.env.BASE_URL || "http://localhost:5000";

function url(): string {
  if (process.env.PGDATABASE_URL) return process.env.PGDATABASE_URL;
  const h = process.env.PGHOST || "127.0.0.1";
  const p = process.env.PGPORT || 5432;
  const n = process.env.PGDATABASE || "postgres";
  const u = process.env.PGUSER || "postgres";
  const w = process.env.PGPASSWORD || "";
  return `postgresql://${encodeURIComponent(u)}:${encodeURIComponent(w)}@${h}:${p}/${n}`;
}
function pool() {
  const u = new URL(url());
  return new pg.Pool({
    host: u.hostname, port: Number(u.port || 5432),
    database: decodeURIComponent(u.pathname.replace(/^\//, "")),
    user: decodeURIComponent(u.username),
    password: u.password ? decodeURIComponent(u.password) : undefined,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 8000,
  });
}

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

const results: { name: string; pass: boolean; info?: string }[] = [];
const record = (name: string, pass: boolean, info?: string) => {
  results.push({ name, pass, info });
  console.log(`${pass ? "PASS" : "FAIL"} | ${name}${info ? " | " + info : ""}`);
};

// 使用应用真实的 scrypt 哈希（与登录校验 verifyPassword 完全一致）
import { hashPassword } from "../src/lib/db";

const db = pool();
const created: { kind: string; id: number }[] = [];

async function main() {
  // 0. 教师登录
  const { body: login } = await j<any>("/api/teacher/login", {
    method: "POST",
    body: JSON.stringify({ username: "demo", password: process.env.DEMO_TEACHER_PASSWORD || "demo123" }),
  });
  const ttoken: string = login.token;
  const teacherId = login.teacher?.id;
  record("教师登录", !!ttoken, `teacherId=${teacherId}`);

  // 1. 建测试班级
  const className = `安全自测班_${Date.now()}`;
  const createCls = await j<any>("/api/teacher/classes", {
    method: "POST",
    headers: { "x-teacher-token": ttoken },
    body: JSON.stringify({ name: className }),
  });
  const classId: number = createCls.body?.class?.id ?? createCls.body?.id;
  created.push({ kind: "class", id: classId });
  record("创建测试班级", !!classId, `classId=${classId}`);

  // 2. 建 1 名学生（直接插库以便精确控制 id；密码 123456）
  const pwHash = hashPassword("123456");
  // 找到一个与"某道题 id"相同的学生 id：先取当前学生最大 id，再让题目 id = 学生 id。
  // 插入学生（自增），记下 sid。
  const stuIns = await db.query(
    `INSERT INTO students(class_id,name,password) VALUES($1,$2,$3) RETURNING id,name`,
    [classId, "安全测试生", pwHash],
  );
  const sid = Number(stuIns.rows[0].id);
  const sname = stuIns.rows[0].name;
  created.push({ kind: "student", id: sid });
  record("创建测试学生", !!sid, `studentId=${sid} name=${sname}`);

  // 3. 直接插一道题，显式指定 id = sid（占用与学生相同的 id），teacher_id=演示老师
  //    questions 必填：type/language/difficulty/stem/answer/teacher_id/status
  let qId = sid;
  // 若该 id 已被占用（题目 id 复用），就换一个：用 students 现有 id 里挑一个与某题可对齐的。
  // 先看 sid 这个 question id 是否空闲
  const occ = await db.query(`SELECT id FROM questions WHERE id=$1`, [sid]);
  if (occ.rows.length) {
    // 选一个肯定没被题目占用的 id：取 questions 最大 id 之后、并确保该值上有学生。
    // 直接把学生 id 对齐到"新建一道显式 id 的题"——改为：新建题目显式 id = 一个新学生 id。
    // 简化：再插一个学生取其 id 作为目标 qid。
    const s2 = await db.query(
      `INSERT INTO students(class_id,name,password) VALUES($1,$2,$3) RETURNING id`,
      [classId, "安全测试生2", pwHash],
    );
    const sid2 = Number(s2.rows[0].id);
    created.push({ kind: "student", id: sid2 });
    const occ2 = await db.query(`SELECT id FROM questions WHERE id=$1`, [sid2]);
    if (occ2.rows.length) throw new Error(`无法构造同 id：${sid} 和 ${sid2} 都被题目占用`);
    qId = sid2;
  }
  await db.query(
    `INSERT INTO questions(id,type,language,knowledge_point,difficulty,title,stem,answer,teacher_id,status)
     VALUES($1,'choice','both','安全自测',1,'同id题','下列说法正确的是？','A',$2,'active')`,
    [qId, teacherId],
  );
  created.push({ kind: "question", id: qId });
  // 同步序列，避免后续自增冲突
  await db.query(`SELECT setval(pg_get_serial_sequence('questions','id'), GREATEST((SELECT MAX(id) FROM questions), $1))`, [qId]);
  record("构造同 id 场景", true, `questionId=${qId} === studentId=${qId ? "见下" : ""}; 目标学生 studentId=${sid}`);

  // 4. 调用 DELETE /api/teacher/questions/<qId>（qId == 某个学生 id）
  const delQ = await j<any>(`/api/teacher/questions/${qId}`, {
    method: "DELETE",
    headers: { "x-teacher-token": ttoken },
  });
  record("删题接口返回 200/ok", delQ.status === 200 && delQ.body?.ok === true, `status=${delQ.status}`);

  // 5. 断言：题目被软删（status=deleted），但两个学生都还在
  const qRow = await db.query(`SELECT status FROM questions WHERE id=$1`, [qId]);
  record("题目被软删(status=deleted)", qRow.rows[0]?.status === "deleted", `status=${qRow.rows[0]?.status}`);

  const stuStill = await db.query(`SELECT id,name FROM students WHERE id=$1`, [sid]);
  record(`同 id 学生仍在 students 表 (sid=${sid})`, stuStill.rows.length === 1 && stuStill.rows[0].name === sname,
    `found=${stuStill.rows.length} name=${stuStill.rows[0]?.name}`);
  if (qId !== sid) {
    const stu2 = await db.query(`SELECT id FROM students WHERE id=$1`, [qId]);
    record(`同 id 学生仍在 students 表 (sid=${qId})`, stu2.rows.length === 1, `found=${stu2.rows.length}`);
  }

  // 6. 该学生仍可正常登录
  const loginStu = await j<any>("/api/auth/student-login", {
    method: "POST",
    body: JSON.stringify({ classId, studentId: sid, password: "123456" }),
  });
  record("同 id 学生删题后仍可登录", loginStu.body?.ok === true && loginStu.body?.student?.id === sid,
    `ok=${loginStu.body?.ok} err=${loginStu.body?.error || ""}`);

  // 7. 再测删除任务：建含题任务 → 删任务 → 断言学生仍在
  // 建一道有效题（自增）用于任务
  const nq = await db.query(
    `INSERT INTO questions(type,language,knowledge_point,difficulty,title,stem,answer,teacher_id,status)
     VALUES('choice','both','安全自测',1,'任务用题','题干','A',$1,'active') RETURNING id`,
    [teacherId],
  );
  const taskQid = Number(nq.rows[0].id);
  created.push({ kind: "question", id: taskQid });
  const mkAsg = await j<any>("/api/teacher/assignments", {
    method: "POST",
    headers: { "x-teacher-token": ttoken },
    body: JSON.stringify({ classId, questionIds: [taskQid], title: "安全自测任务" }),
  });
  const asgId = mkAsg.body?.id ?? mkAsg.body?.assignmentId ?? mkAsg.body?.assignment?.id;
  record("创建任务", !!asgId, `assignmentId=${asgId}`);
  if (asgId) created.push({ kind: "assignment", id: asgId });
  const delA = await j<any>(`/api/teacher/assignments/${asgId}`, {
    method: "DELETE",
    headers: { "x-teacher-token": ttoken },
  });
  record("删任务接口返回 ok", delA.body?.ok === true, `status=${delA.status}`);
  const stuAfterAsg = await db.query(`SELECT id FROM students WHERE id=$1`, [sid]);
  record("删任务后同 id 学生仍在", stuAfterAsg.rows.length === 1, `found=${stuAfterAsg.rows.length}`);

  // 8. 空题库 / 学生端空状态接口不报错
  const stuQ = await j<any>(`/api/student/questions?studentId=${sid}`);
  record("学生端题库接口 200 且为数组", stuQ.status === 200 && Array.isArray(stuQ.body?.questions ?? stuQ.body),
    `status=${stuQ.status}`);

  // ---- 清理 ----
  for (const c of [...created].reverse()) {
    try {
      if (c.kind === "class") await db.query(`DELETE FROM classes WHERE id=$1`, [c.id]);
      else if (c.kind === "student") await db.query(`DELETE FROM students WHERE id=$1`, [c.id]);
      else if (c.kind === "question") await db.query(`DELETE FROM questions WHERE id=$1`, [c.id]);
      else if (c.kind === "assignment") await db.query(`DELETE FROM assignments WHERE id=$1`, [c.id]);
    } catch (e: any) {
      console.log("cleanup warn:", c.kind, c.id, e?.message);
    }
  }

  const failed = results.filter((r) => !r.pass);
  console.log(`\n结果：通过 ${results.length - failed.length} / 失败 ${failed.length}`);
  await db.end();
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error("自测脚本异常:", e);
  process.exit(1);
});
