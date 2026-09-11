/*
 * 第十轮·真机浏览器验证（Bug C 编程编辑器 + 可见性 UI）。
 * 用 playwright-core + 已缓存 chromium。
 * 跑法：npx tsx scripts/browser-round10.cts
 */
const { chromium } = require("playwright-core");
const path = require("path");

const EXE =
  process.env.CHROME_EXE ||
  "/root/.cache/ms-playwright/chromium-1161/chrome-linux/chrome";
const BASE = process.env.BASE_URL || "http://localhost:5000";

const results: { name: string; pass: boolean; info?: string }[] = [];
const record = (name: string, pass: boolean, info?: string) => {
  results.push({ name, pass, info });
  console.log(`${pass ? "PASS" : "FAIL"} | ${name}${info ? " | " + info : ""}`);
};

async function j(p: string, init?: any) {
  const r = await fetch(`${BASE}${p}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const t = await r.text();
  let b: any = {};
  try { b = t ? JSON.parse(t) : {}; } catch { b = { raw: t }; }
  return { status: r.status, body: b };
}

async function main() {
  const { getStore } = require("../src/lib/db");
  const store = getStore();

  // --- 数据准备：演示班(class 4) 学生小阳 id=39；造一道 public python 编程题 ---
  const STUDENT = { id: 39, classId: 4 };
  const progId = (await store.insertQuestion({
    type: "program", language: "python", knowledge_point: "浏览器自测", difficulty: 1,
    title: "浏览器自测·A+B", answer: "",
    stem: "读入两个整数 a b，输出它们的和。",
    test_cases: [
      { input: "1 2\n", output: "3\n" },
      { input: "10 20\n", output: "30\n" },
    ],
    reference_code: "a,b=map(int,input().split())\nprint(a+b)",
    time_limit_ms: 3000, visibility: "public",
  }, 1)).id;
  // 一道 private 题（应被拦截）
  const privId = (await store.insertQuestion({
    type: "choice", language: "both", knowledge_point: "浏览器自测", difficulty: 1,
    title: "浏览器自测·私有题", stem: "x?", options: ["a", "b"], answer: "A", analysis: "",
  }, 1)).id;
  // 一份只含该编程题的任务（演示班 class 4，demo teacher id 1）
  const assignmentId = await store.createAssignment(1, 4, "浏览器自测任务", null, [progId]);
  console.log(`setup: progId=${progId} privId=${privId} assignmentId=${assignmentId}`);

  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const consoleErrs: string[] = [];
  page.on("console", (m: any) => { if (m.type() === "error") consoleErrs.push(m.text()); });
  page.on("pageerror", (e: any) => consoleErrs.push("pageerror: " + e.message));

  // 注入学生登录态
  await page.addInitScript((s) => {
    localStorage.setItem("oj_student", JSON.stringify({ id: s.id, name: "小阳", classId: s.classId, className: "演示班" }));
  }, STUDENT);

  // 1. 自由练习编程题页：编辑器可见
  await page.goto(`${BASE}/question/${progId}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  const editorTextarea = await page.locator("textarea").count();
  record("自由练习编程题渲染代码输入框(textarea)", editorTextarea >= 1, `textarea count=${editorTextarea}`);

  // 编辑器容器可见且有高度
  const editorVisible = await page.evaluate(() => {
    const ta = document.querySelector("textarea");
    if (!ta) return { found: false };
    const r = ta.getBoundingClientRect();
    return { found: true, w: Math.round(r.width), h: Math.round(r.height), visible: r.width > 50 && r.height > 80 };
  });
  record("编辑器尺寸可见(宽>50 高>80)", !!editorVisible.visible, JSON.stringify(editorVisible));

  // 语言切换按钮（python 题应隐藏 C++ 或只显示适用语言）
  const langBtns = await page.locator("button").allTextContents();
  record("页面存在提交/判题类按钮", langBtns.some((t) => t.includes("提交") || t.includes("判") || t.includes("运行")), `btns=${langBtns.filter(t=>t.length<8).slice(0,12).join("/")}`);

  // 2. 在编辑器里输入正确代码并提交判题
  const ta = page.locator("textarea").first();
  await ta.click();
  await ta.fill("a,b=map(int,input().split())\nprint(a+b)");
  // 找提交按钮
  const submitBtn = page.getByRole("button").filter({ hasText: /提交|判题|运行/ }).first();
  await submitBtn.click().catch(() => {});
  await page.waitForTimeout(3500);
  const bodyText = await page.locator("body").innerText();
  const acOk = /全部用例通过|AC|太棒了/.test(bodyText);
  record("自由练习提交判题通过(AC)", acOk, acOk ? "看到通过反馈" : "未看到AC，body片段=" + bodyText.replace(/\s+/g, " ").slice(0, 160));

  // 3. private 题访问被友好拦截
  await page.goto(`${BASE}/question/${privId}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  const blockedText = await page.locator("body").innerText();
  record("private 题访问显示友好拦截", /还没有开放|不在你的习题|🔒/.test(blockedText), blockedText.replace(/\s+/g, " ").slice(0, 100));

  // 4. 学生练习池能看到 public 编程题
  await page.goto(`${BASE}/student`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  const homeText = await page.locator("body").innerText();
  record("学生首页练习池含公开编程题", homeText.includes("浏览器自测·A+B"), homeText.includes("浏览器自测·A+B") ? "found" : "not found");

  // 4b. 试卷模式：打开任务，编程题应有代码编辑器并可判题
  await page.goto(`${BASE}/assignment/${assignmentId}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  // 卷首可能需要点击「开始 / 第1题」进入作答
  const startBtn = page.getByRole("button").filter({ hasText: /开始|进入|第 ?1 ?题|第一题/ }).first();
  if (await startBtn.count()) { await startBtn.click().catch(() => {}); await page.waitForTimeout(1000); }
  const asgTaCount = await page.locator("textarea").count();
  record("试卷模式编程题渲染代码输入框", asgTaCount >= 1, `textarea count=${asgTaCount}`);
  if (asgTaCount >= 1) {
    const ata = page.locator("textarea").first();
    const box = await ata.boundingBox();
    record("试卷模式编辑器尺寸可见", !!box && box.width > 50 && (box?.height || 0) > 80, JSON.stringify(box && { w: Math.round(box.width), h: Math.round(box.height) }));
    await ata.click();
    await ata.fill("a,b=map(int,input().split())\nprint(a+b)");
    const runBtn = page.getByRole("button").filter({ hasText: /提交|判题|运行/ }).first();
    await runBtn.click().catch(() => {});
    await page.waitForTimeout(3500);
    const asgText = await page.locator("body").innerText();
    record("试卷模式编程判题通过(AC)", /全部用例通过|AC|太棒了/.test(asgText), /全部用例通过|AC|太棒了/.test(asgText) ? "AC" : asgText.replace(/\s+/g, " ").slice(0, 140));
  } else {
    record("试卷模式编辑器尺寸可见", false, "no textarea");
    record("试卷模式编程判题通过(AC)", false, "no editor");
  }

  // 5. 教师端题库可见性标识
  const login = await j("/api/teacher/login", { method: "POST", body: JSON.stringify({ username: "demo", password: "demo123" }) });
  await page.addInitScript((tok) => {
    localStorage.setItem("oj_teacher", JSON.stringify({ id: 1, name: "演示老师", username: "demo", token: tok }));
  }, login.body.token);
  await page.goto(`${BASE}/teacher`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  // 切到「题库管理」tab
  await page.getByRole("button").filter({ hasText: "题库管理" }).first().click().catch(() => {});
  await page.waitForTimeout(1500);
  const tText = await page.locator("body").innerText();
  const hasBadge = /练习池|私有/.test(tText);
  record("教师题库显示可见性标识(练习池/私有)", hasBadge, hasBadge ? "found" : "text=" + tText.replace(/\s+/g, " ").slice(0, 160));

  record("浏览器控制台无报错",
    consoleErrs.filter((e) => !/favicon|hydrat/i.test(e) && !/403|Forbidden/.test(e)).length === 0,
    consoleErrs.slice(0, 3).join(" || ").slice(0, 200));

  await browser.close();

  // 清理
  try { await store.deleteAssignment(assignmentId); } catch (e: any) { console.log("del assignment fail", e?.message); }
  await store.deleteQuestion(progId);
  await store.deleteQuestion(privId);
  console.log("cleanup: assignment", assignmentId, "questions", progId, privId);

  const passed = results.filter((r) => r.pass).length;
  console.log(`\n==== BROWSER ${passed}/${results.length} passed ====`);
  if (passed !== results.length) process.exitCode = 1;
}

main().catch((e) => { console.error("FATAL", e); process.exitCode = 1; });
