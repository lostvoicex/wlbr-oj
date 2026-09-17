import { chromium } from "playwright-core";
const CHROME =
  "/root/.cache/ms-playwright/chromium-1161/chrome-linux/chrome" ||
  "/root/.cache/ms-playwright/chromium-1187/chrome-linux/chrome";
const BASE = "http://localhost:5000";

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME,
    args: ["--no-sandbox"],
  });
  const ctx = await browser.newContext({ viewport: { width: 980, height: 1200 } });
  const page = await ctx.newPage();
  let pass = 0;
  let fail = 0;
  const check = (name: string, cond: boolean) => {
    if (cond) {
      pass++;
      console.log("PASS " + name);
    } else {
      fail++;
      console.log("FAIL " + name);
    }
  };

  // 注入学生 小阳 id=39 登录态
  await page.addInitScript(() => {
    localStorage.setItem(
      "oj_student",
      JSON.stringify({ id: 39, name: "小阳", classId: 4, className: "启蒙一班" }),
    );
  });

  const consoleErrors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => consoleErrors.push(String(e)));

  // 自由练习：编程题 69（public）
  await page.goto(BASE + "/question/69", { waitUntil: "networkidle" });
  await page.waitForTimeout(800);

  // 是否有代码编辑器
  const editor = await page.locator("textarea").first();
  check("编程题页存在代码 textarea", (await editor.count()) > 0);

  // 是否有「试跑数据」输入框（标准输入）
  const stdinBox = page.locator("textarea").nth(1);
  check("存在标准输入(试跑数据)框", (await stdinBox.count()) > 0);

  // 在标准输入框填入 5 7，点击运行看看
  if ((await stdinBox.count()) > 0) {
    await stdinBox.fill("5 7");
    await page.getByText("▶ 运行看看").click();
    await page.waitForTimeout(1200);
    const body = await page.textContent("body") || "";
    check("「运行看看」显示输出 12", body.includes("12"));
  }

  // 提交判题仍正常
  const submitBtn = await page.getByText("🚀 提交判题");
  check("存在提交判题按钮", (await submitBtn.count()) > 0);

  // AI 助教悬浮球存在
  await page.waitForTimeout(300);
  const body2 = await page.textContent("body") || "";
  check("自由练习页存在 AI 助教", /助手|助教|AI/.test(body2));

  // 试卷模式：建一个含题69的任务并打开
  const loginTok = await page.evaluate(async () => {
    const r = await fetch("/api/teacher/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "demo", password: "demo123" }),
    });
    const d = await r.json();
    return d.token;
  });
  const tmp = await page.evaluate(async (tok) => {
    const h = { "Content-Type": "application/json", "x-teacher-token": tok };
    // 用演示班4（学生39小阳所在班）建任务，保证学生能访问试卷
    const classId = 4;
    const assign = await (await fetch("/api/teacher/assignments", { method: "POST", headers: h, body: JSON.stringify({ classId, title: "浏览器自测任务10", questionIds: [69] }) })).json();
    return { classId, assignmentId: assign.id };
  }, loginTok);
  check("浏览器自测任务已建(演示班)", !!tmp.assignmentId);

  // 打开试卷模式第1题
  if (tmp.assignmentId) {
    await page.goto(BASE + "/assignment/" + tmp.assignmentId, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    const editor2 = await page.locator("textarea").first();
    check("试卷模式存在代码 textarea", (await editor2.count()) > 0);
    const stdinBox2 = page.locator("textarea").nth(1);
    check("试卷模式存在试跑数据框", (await stdinBox2.count()) > 0);
    const body3 = await page.textContent("body") || "";
    check("试卷模式存在 AI 助教", /助手|助教|AI/.test(body3));
    // 试卷试跑
    if ((await stdinBox2.count()) > 0) {
      await stdinBox2.fill("6 9");
      const runBtn = await page.getByText("▶ 运行看看");
      if ((await runBtn.count()) > 0) {
        await runBtn.first().click();
        await page.waitForTimeout(1200);
        const body4 = await page.textContent("body") || "";
        check("试卷模式运行输出 15", body4.includes("15"));
      } else {
        check("试卷模式运行按钮存在", false);
      }
    }
    // 清理：删掉自测任务（演示班保留）
    if (tmp.assignmentId) {
      await page.evaluate(async ({ aid, tok }) => {
        await fetch("/api/teacher/assignments/" + aid, { method: "DELETE", headers: { "x-teacher-token": tok } });
      }, { aid: tmp.assignmentId, tok: loginTok });
    }
  }

  // 禁止除标准输入外报错
  const realErrors = consoleErrors.filter((e) => !e.includes("Hydration"));
  check("无浏览器控制台报错", realErrors.length === 0);
  if (realErrors.length) console.log("CONSOLE_ERRORS:", realErrors.slice(0, 5));

  await browser.close();
  console.log("\nRESULT pass=" + pass + " fail=" + fail);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => {
  console.error("BROWSE_FAIL", e);
  process.exit(2);
});