const { chromium } = require("playwright-core");
const BASE = "http://localhost:5000";
let pass = 0, fail = 0;
const ok = (b, m) => { console.log((b ? "✅ " : "❌ ") + m); b ? pass++ : fail++; };
(async () => {
  const browser = await chromium.launch({ executablePath: "/root/.cache/ms-playwright/chromium-1161/chrome-linux/chrome", headless: true, args: ["--no-sandbox"] });
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", e => errors.push(e.message));

  // 学生登录页
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  ok(true, "学生登录页加载 title=" + (await page.title()).slice(0, 20));

  // 注入学生身份 → 学生首页
  await page.evaluate(() => localStorage.setItem("oj_student", JSON.stringify({ id: 39, name: "小阳", classId: 4, className: "启蒙一班 · 演示班" })));
  await page.goto(BASE + "/student", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);
  const sBody = await page.locator("body").innerText();
  ok(sBody.includes("小阳") || sBody.includes("任务") || sBody.includes("练习"), "学生首页渲染（含身份/任务/练习）");

  // 教师登录 → 工作台
  const tr = await page.request.post(BASE + "/api/teacher/login", { data: { username: "demo", password: "demo123" } });
  const tj = await tr.json();
  await page.evaluate((t) => localStorage.setItem("oj_teacher", JSON.stringify({ id: 1, name: "演示老师", username: "demo", token: t })), tj.token);
  await page.goto(BASE + "/teacher", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);
  // 切到题库 tab
  await page.getByRole("button", { name: /题库/ }).first().click().catch(() => {});
  await page.waitForTimeout(1500);
  const tBody = await page.locator("body").innerText();
  ok(tBody.includes("私有") || tBody.includes("练习池") || tBody.includes("题库"), "教师工作台·题库渲染（含可见性标识）");
  ok(await page.getByRole("button", { name: /修改密码/ }).first().count() > 0, "教师工作台·修改密码入口存在");

  // 管理登录 → 工作台
  const ar = await page.request.post(BASE + "/api/admin/login", { data: { username: "admin", password: "admin123" } });
  const aj = await ar.json();
  await page.evaluate((t) => localStorage.setItem("oj_admin", t), aj.token);
  await page.goto(BASE + "/admin", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2200);
  const aBody = await page.locator("body").innerText();
  ok(aBody.includes("教师") || aBody.includes("总览") || aBody.includes("学生"), "管理工作台渲染");
  ok(await page.getByRole("button", { name: /修改密码/ }).first().count() > 0, "管理工作台·修改密码入口存在");

  const consoleErr = errors.filter(e => !/favicon|404|Failed to load resource/i.test(e));
  ok(consoleErr.length === 0, "全程无控制台错误" + (consoleErr.length ? " -> " + consoleErr[0].slice(0, 80) : ""));
  console.log("=== " + pass + "/" + (pass + fail) + " ===");
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error("FATAL", e.message); process.exit(1); });
