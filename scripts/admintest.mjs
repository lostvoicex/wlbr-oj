// 管理员天眼看板扩展 - 补充自测
const BASE = "http://localhost:5000";
const H = { "Content-Type": "application/json" };
let fail = 0;
async function j(res) { try { return await res.json(); } catch { return { _raw: await res.text().catch(() => "?") }; } }
async function check(name, cond, extra = "") { console.log((cond ? "PASS " : "FAIL ✗ ") + name + (cond ? "" : "  → " + extra)); if (!cond) fail++; }

// admin 登录
const ad = await j(await fetch(`${BASE}/api/admin/login`, { method: "POST", headers: H, body: JSON.stringify({ username: "admin", password: "admin123" }) }));
const ATH = { "x-admin-token": ad.token, "Content-Type": "application/json" };
check("管理员登录", !!ad.token, JSON.stringify(ad).slice(0, 80));

// 教师 token
const te = await j(await fetch(`${BASE}/api/teacher/login`, { method: "POST", headers: H, body: JSON.stringify({ username: "demo", password: "demo123" }) }));
const TTH = { "x-teacher-token": te.token, "Content-Type": "application/json" };

// 1) 无 token → 401
{
  const r = await fetch(`${BASE}/api/admin/overview/archive`, { headers: { "Content-Type": "application/json" } });
  check("无 token 访问归档 → 401", r.status === 401, "status=" + r.status);
}
// 2) 教师 token → 拒绝(401/403)
{
  const r = await fetch(`${BASE}/api/admin/overview/archive`, { headers: TTH });
  check("教师 token 访问归档被拒", r.status === 401 || r.status === 403, "status=" + r.status);
}
// 3) 管理员查归档（全部）
{
  const r = await fetch(`${BASE}/api/admin/overview/archive`, { headers: ATH });
  const d = await j(r);
  check("管理员归档返回结构", r.ok && Array.isArray(d?.generated) && Array.isArray(d?.assignments), "ok=" + r.ok + " generated=" + (Array.isArray(d?.generated) ? d.generated.length : "?" ));
  if (d.generated?.[0]) check("出题动态含 teacherName", !!d.generated[0].teacherName, JSON.stringify(d.generated[0]).slice(0, 90));
}
// 4) 管理员概览含任务统计
{
  const r = await fetch(`${BASE}/api/admin/overview`, { headers: ATH });
  const d = await j(r);
  const ov = d?.overview ?? d;
  check("概况含累计/进行中任务", typeof ov?.totalAssignments === "number" && typeof ov?.activeAssignments === "number", "total=" + ov?.totalAssignments + " active=" + ov?.activeAssignments);
}
// 5) 教师下钻含任务/出题动态
{
  const tl = await j(await fetch(`${BASE}/api/admin/overview/teachers`, { headers: ATH }));
  const arr = Array.isArray(tl?.teachers) ? tl.teachers : Array.isArray(tl?.data) ? tl.data : [];
  const id = arr.length ? arr[arr.length - 1]?.id : undefined;
  if (id) {
    const r = await fetch(`${BASE}/api/admin/overview/teachers/${id}`, { headers: ATH });
    const d = await j(r);
    console.log("DEBUG detail:", JSON.stringify({status:r.status, ok:d.ok, error:d.error, keys:Object.keys(d||{}), assigns:Array.isArray(d.assignments)?d.assignments.length:"NA", recent:Array.isArray(d.recentQuestions)?d.recentQuestions.length:"NA"}).slice(0,300));
    check("教师下钻含任务动态", Array.isArray(d?.assignments), "assignments=" + (d?.assignments?.length ?? "?"));
    check("教师下钻含出题动态", Array.isArray(d?.recentQuestions), "recent=" + (d?.recentQuestions?.length ?? "?"));
  } else {
    check("教师下钻含任务动态", false, "无教师 id");
    check("教师下钻含出题动态", false, "无教师 id");
  }
}
console.log(fail === 0 ? "\n✅ 管理员补充自测全部通过" : `\n❌ ${fail} 项自测未通过`);