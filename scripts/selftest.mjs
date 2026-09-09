const BASE = "http://localhost:5000";
const H = { "Content-Type": "application/json" };
const ok = (c) => `${c ? "PASS" : "FAIL ✗"}`;
let fails = 0;
const check = (name, cond, extra = "") => {
  console.log(`${ok(cond)}  ${name}${extra ? "  → " + extra : ""}`);
  if (!cond) fails++;
};
const j = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t }; } };

async function main() {
  // 1. 老师登录
  const t = await j(await fetch(`${BASE}/api/teacher/login`, { method: "POST", headers: H, body: JSON.stringify({ username: "demo", password: "demo123" }) }));
  check("老师登录", t.ok && t.token, `token=${t.token ? t.token.slice(0, 12) + "…" : "无"}`);
  if (!t.token) return;
  const TH = { "x-teacher-token": t.token, "Content-Type": "application/json" };

  // 2. 班级（演示班）
  const cl = await j(await fetch(`${BASE}/api/teacher/classes`, { headers: { "x-teacher-token": t.token } }));
  const demo = cl.classes.find((c) => c.code === "224722");
  check("找到演示班", !!demo, `code=${demo?.code}`);

  // 3. 批量导入 11 人（10 新 + 1 重名「小阳」）；名字带随机后缀保证幂等
  const tag = Math.random().toString(36).slice(2, 7);
  const names = [];
  for (let i = 1; i <= 10; i++) names.push(`自测${tag}${i}`);
  names.push("小阳");
  const imp = await j(await fetch(`${BASE}/api/teacher/classes/${demo.id}/students`, { method: "POST", headers: TH, body: JSON.stringify({ names }) }));
  check("批量导入 11 人：10 成功", imp.count === 10, `count=${imp.count}`);
  check("重名被拦截", Array.isArray(imp.skipped) && imp.skipped.includes("小阳"), `skipped=${JSON.stringify(imp.skipped)}`);

  // 4. 拿 3 道题（优先单选）与答案
  const ql = await j(await fetch(`${BASE}/api/teacher/questions`, { headers: { "x-teacher-token": t.token } }));
  const items = ql.items || ql.questions || [];
  const choices = items.filter((q) => q.type === "choice");
  const pick3 = choices.length >= 3 ? choices.slice(0, 3) : items.slice(0, 3);
  check("题库取 3 道题", pick3.length === 3, pick3.map((q) => `#${q.id}:${q.type}`).join(","));
  const qids = pick3.map((q) => q.id);

  // 5. 布置任务
  const asg = await j(await fetch(`${BASE}/api/teacher/assignments`, { method: "POST", headers: TH, body: JSON.stringify({ classId: demo.id, title: "自测·课堂闯关", deadline: "2030-01-01T10:00:00", questionIds: qids }) }));
  check("布置任务 3 题", asg.ok && asg.id, asg.ok ? `assignmentId=${asg.id}` : `error=${asg.error}`);

  // 6. 学生登录（用演示班第一名学生 小阳）
  const stu0 = demo.students[0];
  const stu = await j(await fetch(`${BASE}/api/auth/student-login`, { method: "POST", headers: H, body: JSON.stringify({ classId: demo.id, studentId: stu0.id, password: "123456" }) }));
  check("学生登录", stu.ok, `name=${stu.student?.name}`);
  const sid = stu.student.id;

  // 7. 学生任务列表（应含刚布置的任务 + 进度 0/n）
  const sa = await j(await fetch(`${BASE}/api/student/assignments?studentId=${sid}`));
  const mine = (sa.assignments || []).find((a) => a.id === asg.id);
  check("学生看到任务", !!mine, mine ? `${mine.title} 题数=${mine.item_count}` : "无");
  check("进度初始 0", mine ? mine.done === 0 : false, `done=${mine?.done}/${mine?.item_count}`);

  // 8. 试卷详情（一次一题）
  const sd = await j(await fetch(`${BASE}/api/student/assignments/${asg.id}?studentId=${sid}`));
  const dq = sd.assignment?.questions || [];
  check("试卷详情加载题目", sd.ok && Array.isArray(dq) && dq.length === 3, `n=${dq.length}`);

  // 9. 提交第 1 题（用老师端题目详情拿到的正确答案），应判对
  const q0 = dq[0];
  const tq0 = await j(await fetch(`${BASE}/api/teacher/questions/${q0.id}`, { headers: { "x-teacher-token": t.token } }));
  const correctAnswer = tq0.question?.answer;
  const sub = await j(await fetch(`${BASE}/api/question/choice`, { method: "POST", headers: H, body: JSON.stringify({ studentId: sid, questionId: q0.id, answer: correctAnswer, assignmentId: asg.id }) }));
  check("提交第1题判对(AC)", sub.ok && sub.correct, `correct=${sub.correct}`);

  // 10. 进度应 1/3
  const sa2 = await j(await fetch(`${BASE}/api/student/assignments?studentId=${sid}`));
  const mine2 = (sa2.assignments || []).find((a) => a.id === asg.id);
  check("进度 → 1/3（编程题 AC / 选择判断答对计完成）", mine2 ? mine2.done === 1 : false, `done=${mine2?.done}/${mine2?.item_count}`);

  // 11. 错题状态：提交错误答案 → 不增加进度
  const wrong = q0.type === "judge" ? (correctAnswer === "正确" ? "错误" : "正确") : (Array.isArray(q0.options) && q0.options.length > 1 ? q0.options.find((o) => o !== correctAnswer) : "");
  if (wrong) {
    const sw = await j(await fetch(`${BASE}/api/question/choice`, { method: "POST", headers: H, body: JSON.stringify({ studentId: sid, questionId: q0.id, answer: String(wrong), assignmentId: asg.id }) }));
    check("错误答案判为未过", sw.ok && !sw.correct, `correct=${sw.correct}`);
    const sa3 = await j(await fetch(`${BASE}/api/student/assignments?studentId=${sid}`));
    const mine3 = (sa3.assignments || []).find((a) => a.id === asg.id);
    check("错误答案不增加进度(仍1/3)", mine3.done === 1, `done=${mine3?.done}`);
  }

  // 12. 教师查看完成情况
  const pr = await j(await fetch(`${BASE}/api/teacher/assignments/${asg.id}/progress`, { headers: { "x-teacher-token": t.token } }));
  check("教师查看完成情况", pr.ok && pr.students && pr.students.length > 0, `学生=${pr.students?.length} 交卷=${(pr.students || []).filter((r) => r.done > 0).length}`);

  // 13. 教学记录归档
  const ar = await j(await fetch(`${BASE}/api/teacher/archive`, { headers: { "x-teacher-token": t.token } }));
  check("教学记录（出题+布置）", ar.ok && Array.isArray(ar.generated) && Array.isArray(ar.assignments), `出题=${ar.generated?.length} 布置=${ar.assignments?.length}`);
}

main()
  .catch((e) => { console.log("FATAL", e?.message || e); fails = 99; })
  .finally(() => {
    console.log(fails === 0 ? "\n✅ 全部自测通过" : `\n❌ ${fails} 项自测未通过`);
    process.exit(fails === 0 ? 0 : 1);
  });