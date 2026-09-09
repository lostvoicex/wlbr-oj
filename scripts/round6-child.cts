/**
 * round6 子进程：在 LLM_BASE_URL 指向本地 mock 的前提下，跑真实
 * generateQuestions + createGenerationJob + getQuestion，断言 mode/params/prompt/落库。
 * mock 服务每次把收到的 system prompt 写到 /tmp/round6-prompt.txt，子进程据此断言。
 */
const fs = require("fs");
const pg = require("pg");
const { generateQuestions } = require("../src/lib/generator");
const { getStore } = require("../src/lib/db");

const PROMPT_FILE = "/tmp/round6-prompt.txt";
try { fs.unlinkSync(PROMPT_FILE); } catch {}

const u = new URL(process.env.PGDATABASE_URL || "");
const pgpool = new pg.Pool({
  host: u.hostname, port: Number(u.port || 5432),
  database: decodeURIComponent(u.pathname.replace(/^\//, "")),
  user: decodeURIComponent(u.username),
  password: u.password ? decodeURIComponent(u.password) : undefined,
  ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 8000,
});

const SYSTEMS = [
  { sys: "gesp-cpp", cn: "GESP C++", must: ["GESP C++", "一级"], forbidden: ["CLE"] },
  { sys: "gesp-python", cn: "GESP Python", must: ["GESP Python", "一级"], forbidden: ["CLE"] },
  { sys: "cle-cpp", cn: "CLE C", must: ["CLE", "一级"], forbidden: ["GESP"] },
  { sys: "cle-py", cn: "CLE Python", must: ["CLE Python", "一级"], forbidden: ["GESP"] },
];

// 标签里级别用中文「一级」，而确定性 exam_ref 里级别用阿拉伯数字「1 级」——两者分开断言
const REF_MUST: Record<string, string[]> = {
  "gesp-cpp": ["GESP C++", "1 级"],
  "gesp-python": ["GESP Python", "1 级"],
  "cle-cpp": ["CLE C", "1 级"],
  "cle-py": ["CLE Python", "1 级"],
};

let pass = 0, fail = 0;
function rec(ok: boolean, name: string, detail = "") {
  if (ok) { pass++; console.log("  ✅", name); }
  else { fail++; console.log("  ❌", name, "—", detail); }
}
// 等待 mock 写 prompt
function readPrompt(): string {
  for (let i = 0; i < 50; i++) {
    try { if (fs.existsSync(PROMPT_FILE)) return fs.readFileSync(PROMPT_FILE, "utf8"); } catch {}
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  return "";
}

async function main() {
  const store = getStore();
  const teacher = await store.getTeacherByUsername("demo");
  const teacherId = teacher.id;
  const createdQ: number[] = [];
  const createdJobs: number[] = [];

  for (const s of SYSTEMS) {
    console.log(`\n=== ${s.sys}（${s.cn}）1 级 ===`);
    const jobParams = { knowledgePoint: "顺序结构", difficulty: 1, language: "python", type: "choice", examSys: s.sys, examLevel: 1, batchCounts: { choice: 2 } };
    const jobId = await store.createGenerationJob(teacherId, jobParams);
    createdJobs.push(jobId);
    const job = await store.getGenerationJob(jobId, teacherId);
    rec(job.mode === "exam", `[${s.sys}] job.mode=exam`, `mode=${job.mode}`);
    rec(job.params?.examSys === s.sys && job.params?.examLevel === 1, `[${s.sys}] params.examSys/Level 正确`, JSON.stringify(job.params));

    try { fs.unlinkSync(PROMPT_FILE); } catch {}
    const res = await generateQuestions(
      { knowledgePoint: "顺序结构", difficulty: 1, language: "python", teacherId, examSys: s.sys, examLevel: 1, batchCounts: { choice: 2 }, headers: {} },
      "choice",
    );
    const prompt = readPrompt();
    rec(s.must.every((m: string) => prompt.includes(m)), `[${s.sys}] prompt 含 ${JSON.stringify(s.must)}`, `snippet=${prompt.slice(prompt.search(/GESP|CLE/), prompt.search(/GESP|CLE/) + 40)}`);
    rec(s.forbidden.every((f: string) => !prompt.includes(f)), `[${s.sys}] prompt 不含 ${JSON.stringify(s.forbidden)}`);
    rec(/不要[^。]*exam_ref/.test(prompt.replace(/\n/g, " ")), `[${s.sys}] prompt 明确禁止 LLM 输出 exam_ref`);

    const ids = res.inserted.map((i: any) => i.id);
    createdQ.push(...ids);
    rec(ids.length === 2, `[${s.sys}] 入库 2 道`, `got ${ids.length} failures=${res.failures.length}`);
    const refMust = REF_MUST[s.sys];
    for (const id of ids) {
      const q = await store.getQuestion(id);
      const ref = q?.exam_ref || "";
      rec(refMust.every((m: string) => ref.includes(m)) && s.forbidden.every((f: string) => !ref.includes(f)),
        `[${s.sys}] 题#${id} exam_ref 正确`, `ref="${ref}"`);
      rec(q?.exam_sys === s.sys && q?.exam_level === 1, `[${s.sys}] 题#${id} exam_sys/level 落库`, `sys=${q?.exam_sys} lv=${q?.exam_level}`);
    }
  }

  console.log(`\n=== none 不对标 ===`);
  try { fs.unlinkSync(PROMPT_FILE); } catch {}
  const res0 = await generateQuestions(
    { knowledgePoint: "顺序结构", difficulty: 1, language: "python", teacherId, examSys: "none", batchCounts: { choice: 2 }, headers: {} },
    "choice",
  );
  const ids0 = res0.inserted.map((i: any) => i.id);
  createdQ.push(...ids0);
  let noneOk = true, noneDetail = "";
  for (const id of ids0) {
    const q = await store.getQuestion(id);
    if ((q?.exam_ref || "") !== "" || (q?.exam_sys ?? "") !== "") { noneOk = false; noneDetail = `题#${id} ref="${q?.exam_ref}" sys=${q?.exam_sys}`; }
  }
  rec(noneOk, `[none] exam_ref 空、exam_sys 空`, noneDetail);
  const p0 = readPrompt();
  const nonePromptClean = /不做考级对标/.test(p0) && /不要[^。]*exam_ref/.test(p0.replace(/\n/g, " "));
  rec(nonePromptClean, `[none] prompt 明确「不做考级对标」且禁止 exam_ref`, p0.includes("不做考级对标") ? "(含不做考级对标)" : p0.slice(0, 30));
  const j0 = await store.createGenerationJob(teacherId, { knowledgePoint: "顺序结构", difficulty: 1, language: "python", type: "choice", examSys: "none", batchCounts: { choice: 2 } });
  createdJobs.push(j0);
  rec((await store.getGenerationJob(j0, teacherId)).mode === "general", `[none] job.mode=general`);

  // 清理
  for (const id of createdQ) await pgpool.query(`DELETE FROM questions WHERE id=$1`, [id]);
  for (const id of createdJobs) { await pgpool.query(`DELETE FROM generation_job_questions WHERE job_id=$1`, [id]); await pgpool.query(`DELETE FROM generation_jobs WHERE id=$1`, [id]); }
  console.log(`\n清理测试题 ${createdQ.length} 道、job ${createdJobs.length} 个`);
  await pgpool.end();
  console.log(`\n结果：通过 ${pass} / 失败 ${fail}`);
  process.exit(fail === 0 ? 0 : 1);
}
main().catch((e) => { console.error("子进程异常", e); process.exit(1); });
