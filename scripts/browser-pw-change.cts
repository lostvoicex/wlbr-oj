/* 浏览器真机验证：教师/管理员工作台「修改密码」入口 */
import { chromium } from "playwright-core"; // 使用 playwright-core（chromium 缓存可用）
const path = "/root/.cache/ms-playwright/chromium-1161/chrome-linux/chrome";
const base = "http://localhost:5000";
const errors: string[] = [];
let pass = 0, fail = 0;
const ok = (n: string, c: boolean, extra = "") => {
  if (c) { pass++; console.log("PASS", n); }
  else { fail++; console.log("FAIL", n, extra); }
};

(async () => {
  const browser = await chromium.launch({ executablePath: path, args: ["--no-sandbox"] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console.error: " + m.text()); });

  // 1) 教师登录有正确的 localStorage 格式
  await page.goto(base + "/teacher/login", { waitUntil: "networkidle" });
  await page.fill('input[type="text"], input[name="username"], input[placeholder*="户名"]', "demo").catch(()=>{});
  // 用 select 或输入框找用户名/密码
  const inputs = page.locator("input");
  const n = await inputs.count();
  await inputs.nth(0).fill("demo");
  await inputs.nth(1).fill("demo123");
  await page.click("button:has-text('登录')");
  await page.waitForURL(/\/teacher$/, { timeout: 8000 }).catch(() => {});
  ok("教师登录成功", page.url().endsWith("/teacher"), page.url());

  // 打开修改密码弹窗
  await page.click("button:has-text('🔑 修改密码')").catch(async () => {
    await page.click("text=修改密码");
  });
  await page.waitForSelector("text=修改密码", { timeout: 3000 }).catch(()=>{});
  ok("教师弹窗出现（含 原密码/新密码/确认新密码）", await page.locator("text=原密码").count() > 0 && await page.locator("text=确认新密码").count() > 0);
  // 关闭弹窗
  await page.click("button[aria-label='关闭']").catch(()=>{});
  await page.keyboard.press("Escape").catch(()=>{});

  // 2) 管理员登录（oj_admin 是纯 token 字符串）
  await page.goto(base + "/admin/login", { waitUntil: "networkidle" });
  await page.locator("input").nth(0).fill("admin");
  await page.locator("input").nth(1).fill("admin123");
  await page.click("button:has-text('登录')");
  await page.waitForURL(/\/admin$/, { timeout: 8000 }).catch(()=>{});
  ok("管理员登录成功", page.url().endsWith("/admin"), page.url());

  await page.click("text=修改密码").catch(()=>{});
  await page.waitForSelector("text=原密码", { timeout: 3000 }).catch(()=>{});
  ok("管理员弹窗出现", await page.locator("text=原密码").count() > 0);

  await browser.close();
  console.log(`\n===== RESULT ${pass}/${pass + fail} =====`);
  errors.forEach((e) => console.log("ERROR-LOG:", e));
  process.exit(fail === 0 ? 0 : 1);
})();