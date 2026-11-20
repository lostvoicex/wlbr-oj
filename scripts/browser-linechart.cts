import { chromium } from "playwright-core";
const BASE = "http://localhost:5000";
const CHROME = "/root/.cache/ms-playwright/chromium-1161/chrome-linux/chrome";
(async () => {
  const r = await fetch(`${BASE}/api/teacher/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "demo", password: "demo123" }) });
  const tt = (await r.json()).token;
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const out: string[] = [];
  const ok = (c: boolean, m: string) => out.push(`${c ? "PASS" : "FAIL"} ${m}`);
  await page.addInitScript((token: string) => { localStorage.setItem("oj_teacher", JSON.stringify({ token, teacher: { id: 1 } })); }, tt);
  await page.goto(`${BASE}/teacher`, { waitUntil: "networkidle" });
  await page.getByText("📊 班级数据", { exact: false }).first().click();
  await page.waitForTimeout(2500);
  // 切到有数据的「启蒙一班 · 演示班」（默认选中的是青葵班，本月无数据）
  await page.locator("select").filter({ has: page.locator("option", { hasText: "启蒙一班" }) }).first().selectOption({ label: "启蒙一班 · 演示班" });
  await page.waitForTimeout(4000);

  // 默认 month 视图：应存在折线图 svg
  let svgCount = await page.locator('svg[aria-label="掌握进度折线图"]').count();
  ok(svgCount > 0, `月报视图存在掌握进度折线图 SVG (${svgCount})`);
  // 标题包含“掌握进度趋势”
  const body = await page.innerText("body");
  ok(body.includes("掌握进度趋势"), "包含「掌握进度趋势·正确率」标题");
  ok(body.includes("0%") && body.includes("100%"), "Y 轴含 0%~100% 刻度");

  // 切到「全部」，应有跨多时间点的折线（path + 多个 circle）
  await page.getByText("全部", { exact: true }).first().click();
  await page.waitForTimeout(1800);
  const pathCount = await page.locator('svg[aria-label="掌握进度折线图"] path[stroke="#10b981"]').count();
  const circleCount = await page.locator('svg[aria-label="掌握进度折线图"] circle').count();
  ok(pathCount > 0, `全部视图绘制了折线 path (${pathCount})`);
  ok(circleCount >= 2, `折线图含多个数据点 circle (${circleCount})`);
  // 面积填充
  const areaCount = await page.locator('svg[aria-label="掌握进度折线图"] path[fill="url(#progFill)"]').count();
  ok(areaCount > 0, `折线下方有渐变面积填充 (${areaCount})`);

  ok(errors.length === 0, `无控制台报错 (${errors.length})`);
  console.log(out.join("\n"));
  console.log(out.every((l) => l.startsWith("PASS")) ? "ALL_PASS" : "SOME_FAIL");
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error("ERR", e); process.exit(1); });
