/**
 * 第六轮端到端自测（真实 HTTP mock LLM）：
 *  - 启动一个本地 OpenAI 兼容 mock 服务，记录每次请求的完整 messages（含 system prompt）
 *  - 以 LLM_BASE_URL / LLM_API_KEY 指向 mock，起子进程跑真实 generator → DB
 *  - 覆盖 route 入参 → createGenerationJob(mode/params) → generateQuestions(prompt 注入) →
 *    validate → 落库 exam_sys/exam_level/exam_ref → getQuestion 详情透出
 *  - 四体系 gesp-cpp / gesp-python / cle-cpp / cle-py 各 2 道 + none 不对标
 *
 * 运行：npx tsx scripts/selftest-round6.cts
 */
const http = require("http");
const fs = require("fs");
const { spawn } = require("child_process");

const PROMPT_FILE = "/tmp/round6-prompt.txt";

const SYSTEMS = [
  { sys: "gesp-cpp", cn: "GESP C++", must: ["GESP C++"], forbidden: ["CLE", "GESP Python"] },
  { sys: "gesp-python", cn: "GESP Python", must: ["GESP Python"], forbidden: ["CLE"] },
  { sys: "cle-cpp", cn: "CLE C", must: ["CLE C 语言"], forbidden: ["GESP"] },
  { sys: "cle-py", cn: "CLE Python", must: ["CLE Python"], forbidden: ["GESP"] },
];

let lastBody: any = null;
function qs(count: number) {
  return {
    questions: Array.from({ length: count }, (_, i) => ({
      title: `考级自测题${i + 1}`,
      stem: `故事化题面：下面哪个说法正确（自测第${i + 1}题）？`,
      options: ["A. 选项甲", "B. 选项乙", "C. 选项丙", "D. 选项丁"],
      answer: "A",
      analysis: "解析：说明正确思路；B 把赋值当比较，C 循环边界多一次，D 变量未初始化。",
    })),
  };
}
const mock = http.createServer((req: any, res: any) => {
  let raw = "";
  req.on("data", (d: any) => (raw += d));
  req.on("end", () => {
    try {
      lastBody = JSON.parse(raw);
      const sys = (lastBody.messages || []).find((m: any) => m.role === "system")?.content || "";
      fs.writeFileSync(PROMPT_FILE, sys, "utf8");
    } catch { lastBody = { raw }; }
    const n = 2; // 每次给 2 道候选
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(qs(n)) } }] }));
  });
});

function startMock(): Promise<number> {
  return new Promise((resolve) => mock.listen(0, "127.0.0.1", () => resolve((mock.address() as any).port)));
}

function runChild(port: number): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    const child = spawn("npx", ["tsx", __dirname + "/round6-child.cts"], {
      cwd: __dirname + "/..",
      env: {
        ...process.env,
        LLM_BASE_URL: `http://127.0.0.1:${port}/v1`,
        LLM_API_KEY: "mock-key",
        LLM_MODEL: "mock-model",
      },
    });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => resolve({ code: code || 0, out }));
  });
}

async function main() {
  const port = await startMock();
  // 等待一轮子进程顺序跑完全部体系；mock 在每个 system 切换前由子进程通过标记文件回传 prompt
  const { code, out } = await runChild(port);
  console.log(out);
  console.log("子进程退出码：", code);
  mock.close();
  process.exit(code === 0 ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
