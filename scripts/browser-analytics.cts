import { chromium } from "playwright-core";
const BASE = "http://localhost:5000";
async function loginTeacher(): Promise<string> {
  const r = await fetch(`${BASE}/api/teacher/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "demo", password: "demo123" }) });
  return (await r.json()).token;
}
let pass = 0, fail = 0;
const ok = (n: string, c: boolean) => { console.log(`${c ? "✅" : "❌"} ${n}`); c ? pass++ : fail++; };
(async () => {
  const tt = await loginTeacher();
  const browser = await chromium.launch({ executablePath: "/root/.cache/ms-playwright/chromium-1161/chrome-linux/chrome", args: ["--no-sandbox"] });
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript((token: string) => { localStorage.setItem("oj_teacher", JSON.stringify({ token, teacher: { id: 1, name: "演示老师", username: "demo" } })); }, tt);
  await page.goto(`${BASE}/teacher`, { waitUntil: "networkidle" });
  // 切到班级数据 tab
  await page.getByText("📊 班级数据", { exact: false }).first().click();
  await page.waitForTimeout(2500);
  // 切到有数据的「启蒙一班·演示班」(id=4)
  await page.locator("select").first().selectOption("4");
  await page.waitForTimeout(3500);
  const body = await page.innerText("body");
  ok("学情分析模块出现", body.includes("学情分析"));
  ok("时间维度切换按钮（月/季/年）", body.includes("月度报告") && body.includes("季度报告") && body.includes("年度报告"));
  ok("报告摘要卡片（期间做题/正确率/已掌握/待巩固）", body.includes("期间做题") && body.includes("已掌握知识点") && body.includes("待巩固知识点"));
  ok("班级知识点掌握概览", body.includes("班级知识点掌握概览"));
  ok("学生知识点掌握情况", body.includes("知识点掌握情况"));
  ok("薄弱点针对性练习推荐", body.includes("针对性练习推荐"));
  ok("学习进度表", body.includes("学习进度"));
  // 切到年度报告
  await page.getByText("年度报告", { exact: true }).first().click();
  await page.waitForTimeout(2500);
  const body2 = await page.innerText("body");
  ok("切换年度报告后仍正常渲染", body2.includes("学情分析") && body2.includes("学习进度"));
  // 已掌握知识点（all 时小阳有"浏览器自测" mastered）
  await page.getByText("全部", { exact: true }).first().click();
  await page.waitForTimeout(2500);
  const body3 = await page.innerText("body");
  ok("全部维度渲染", body3.includes("学情分析"));
  ok("无控制台报错", errors.filter((e) => !e.includes("favicon")).length === 0);
  if (errors.filter((e) => !e.includes("favicon")).length) console.log("ERR:", errors.slice(0, 3));
  await browser.close();
  console.log(`\n== 学情分析 UI 自检: ${pass} 通过, ${fail} 失败 ==`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FATAL", e); process.exit(1); });
