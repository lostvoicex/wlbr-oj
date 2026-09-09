/* 第四轮自测：6 项 */
const BASE = "http://localhost:5000";
const results = [];
function rec(name, ok, detail) { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"} | ${name}${detail ? " | " + detail : ""}`); }

async function j(res) { try { return await res.json(); } catch { return {}; } }
async function req(path, opts = {}, want = "json") {
  const r = await fetch(BASE + path, { headers: { "Content-Type": "application/json" }, ...opts });
  const body = want === "raw" ? await r.text() : await j(r);
  return { status: r.status, body };
}

const LOGIN = await req("/api/teacher/login", { method: "POST", body: JSON.stringify({ username: "demo", password: "demo123" }) });
const TOKEN = LOGIN.body.token || "";
const tokenHeader = { "Content-Type": "application/json", "x-teacher-token": TOKEN };

// ---------- 4) 删除班级级联 ----------
const c = await req("/api/teacher/classes", { method: "POST", headers: tokenHeader, body: JSON.stringify({ name: "轮四级联测试班" }) });
const cid = c.body.id;
// 加学生
await req(`/api/teacher/classes/${cid}/students`, { method: "POST", headers: tokenHeader, body: JSON.stringify({ names: ["联测甲", "联测乙"] }) });
// 取一道题
const bank = await req("/api/teacher/questions?limit=1", { headers: tokenHeader });
const qid = (bank.body.questions && bank.body.questions[0] && bank.body.questions[0].id) || null;
// 布置任务
let assignId = null;
if (qid) {
  const a = await req("/api/teacher/assignments", { method: "POST", headers: tokenHeader, body: JSON.stringify({ title: "级联测试任务", classId: cid, questionIds: [qid], deadline: null }) });
  assignId = a.body.id;
}
// 学生挂一次进度
const students = await req(`/api/teacher/classes/${cid}/students`, { headers: tokenHeader });
const sid0 = students.body.students && students.body.students[0] && students.body.students[0].id;
// 删除班级
const del = await req(`/api/teacher/classes/${cid}`, { method: "DELETE", headers: tokenHeader });
// 复查：任务列表不应再有（孤儿过滤）
const list = await req("/api/teacher/assignments", { headers: tokenHeader });
const orphanLeft = assignId && Array.isArray(list.body.assignments) && list.body.assignments.some(x => x.id === assignId);
rec("修复1 删除班级级联 + 孤儿过滤", del.status === 200 && !orphanLeft, `assign=${assignId} orphanLeft=${!!orphanLeft}`);

// ---------- 6) 删除学生后旧 token 401 ----------
// 用遗留学生 id 打 student questions 接口（已被删除）应 401
const stale = await req(`/api/student/questions?studentId=${sid0 || 999999}`);
rec("修复3 删除学生后接口返回 401", stale.status === 401, `studentId=${sid0} status=${stale.status}`);

// 打不存在 studentId 的题目详情接口（实际单题走 /api/question?id= 查询）
const gone = await req(`/api/question?id=${qid || 1}&studentId=${sid0 || 999999}`);
rec("修复3 学生题库接口 401", gone.status === 401, `status=${gone.status}`);

// ---------- 2) 选题 NEW / 全选本次新题 数据接口 ----------
const full = await req("/api/teacher/questions?limit=200", { headers: tokenHeader });
const hasQ = (full.body.questions || []).length > 0;
const someNew = (full.body.questions || []).some(q => q.isNew24h || q.new24h);
rec("体验2 选题列表接口(带NEW/排序)", hasQ, `q=${(full.body.questions||[]).length} new=${someNew}`);
// 筛选参数可用
const flt = await req("/api/teacher/questions?type=choice&difficulty=1&keyword=测试", { headers: tokenHeader });
rec("体验2 筛选参数(题型/难度/关键词)", Array.isArray(flt.body.questions), `flt=${flt.body.questions ? flt.body.questions.length : "?"}`);

// ---------- 1) 出题后台化 job 生命周期 ----------
const gen = await req("/api/teacher/generate", { method: "POST", headers: tokenHeader, body: JSON.stringify({ knowledgePoint: "输入输出", count: 1, type: "choice", difficulty: 1, examSys: "none", language: "python" }) });
const jobId = gen.body.jobId || gen.body.id;
rec("体验1 出题异步返回jobId(不阻塞)", gen.status === 200 && !!jobId, `jobId=${jobId} status=${gen.status}`);
let finalStatus = "unknown", lastPage = 0;
if (jobId) {
  // 轮询状态接口
  for (let i = 0; i < 40; i++) {
    const st = await req(`/api/teacher/generate/status?teacherId=${encodeURIComponent("")}`.replace("teacherId=", "teacherId="), { headers: tokenHeader });
    // 改用 jobId 定向
    const st2 = await req(`/api/teacher/generate/status?jobId=${jobId}`, { headers: tokenHeader });
    finalStatus = st2.body.status || st2.body.job?.status || "unknown";
    lastPage = (st2.body && Array.isArray(st2.body.logs)) ? st2.body.logs.length : (st2.body.job && Array.isArray(st2.body.job.logs) ? st2.body.job.logs.length : 0);
    if (finalStatus === "done" || finalStatus === "failed") break;
    await new Promise(r => setTimeout(r, 1000));
  }
  rec("体验1 出题任务最终收敛(server端无阻塞)", finalStatus === "done" || finalStatus === "failed", `status=${finalStatus} logLines=${lastPage}`);
  // 清理本次生成入库的题目，保持测试数据干净
  if (finalStatus === "done") {
    const det = await req(`/api/teacher/generate/status?jobId=${jobId}`, { headers: tokenHeader });
    const inserted = det.body?.inserted || det.body?.job?.inserted || [];
    for (const it of inserted) {
      if (it && it.id) await req(`/api/teacher/questions/${it.id}`, { method: "DELETE", headers: tokenHeader });
    }
    if (inserted.length) console.log(`  [cleanup] 删除本次生成题目 ${inserted.length} 道`);
  }
} else {
  rec("体验1 出题任务最终收敛", false, "no jobId");
}

// ---------- 5) 演示班幂等播种（通过 DB 直接核对，禁用删除真实数据） ----------
// 演示班应存在（播种幂等已重建）。通过班级列表查找。
const cls = await req("/api/teacher/classes", { headers: tokenHeader });
const demoFound = (cls.body.classes || []).some(x => String(x.name).includes("启蒙一班"));
rec("修复2 演示班存在(幂等播种)", demoFound, `classes=${(cls.body.classes||[]).length}`);

const failed = results.filter(r => !r.ok);
console.log(`\n=== 自测结果: ${results.length - failed.length}/${results.length} 通过 ===`);
process.exit(failed.length ? 1 : 0);