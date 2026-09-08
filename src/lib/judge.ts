/**
 * 判题沙箱（服务端专用）。
 * MVP：Python 用子进程运行、C++ 用 g++ 编译后运行；施加超时 / 内存限制 / stdin 注入。
 * 接口预留 Docker 判题机替换点（judgeProgram 就是对外统一入口）。
 */
import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import type { TestCase } from "./db";

export type JudgeStatus = "AC" | "WA" | "TLE" | "RE" | "CE";

export interface JudgeOut {
  status: JudgeStatus;
  detail?: string; // 编译错误原文
  output?: string;
  failedCaseIndex?: number;
  expectedOutput?: string;
  actualOutput?: string;
  timeUsedMs?: number;
}

const TMP = process.env.TMPDIR || "/tmp";

function norm(s: string): string {
  return s.replace(/\r\n/g, "\n").replace(/\s+$/g, "");
}

function runOnce(
  cmd: string,
  args: string[],
  opts: { input: string; timeoutMs: number; memMb: number; dir: string },
): Promise<{
    code: number | null;
    stdout: string;
    stderr: string;
    timedOut: boolean;
    timeUsedMs: number;
  }> {
  return new Promise((resolve) => {
    const inputFile = path.join(opts.dir, "stdin.txt");
    fs.writeFileSync(inputFile, opts.input);
    const wrap =
      `ulimit -v ${Math.round(opts.memMb * 1024)} 2>/dev/null; ` +
      `exec timeout -s KILL ${(opts.timeoutMs / 1000).toFixed(3)} `;
    const fullCmd = `${wrap}${cmd} ${args
      .map((a) => `'${a.replace(/'/g, "'\\''")}'`)
      .join(" ")} < '${inputFile}'`;

    const started = Date.now();
    const child = spawn("bash", ["-c", fullCmd], {
      cwd: opts.dir,
      env: { ...process.env, PATH: process.env.PATH || "/usr/bin:/bin" },
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("error", () =>
      resolve({ code: null, stdout, stderr, timedOut, timeUsedMs: 0 }),
    );
    child.on("close", (code) => {
      const timeUsedMs = Date.now() - started;
      resolve({
        code,
        stdout,
        stderr,
        timedOut: code === 137 || code === 124 || stderr.includes("Killed"),
        timeUsedMs,
      });
    });
  });
}

function compileCpp(srcFile: string, binFile: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  return new Promise((resolve) => {
    const child = spawn("g++", [
      "-std=c++17",
      "-O2",
      "-o",
      binFile,
      srcFile,
    ]);
    let err = "";
    child.stderr.on("data", (d) => (err += d.toString()));
    child.on("error", (e) =>
      resolve({ ok: false, error: "无法调用 g++: " + e.message }),
    );
    child.on("close", (code) => {
      if (code === 0) resolve({ ok: true });
      else resolve({ ok: false, error: err });
    });
  });
}

export interface JudgeRequest {
  language: "python" | "cpp";
  code: string;
  testCases: TestCase[];
  timeLimitMs: number;
  memoryLimitMb: number;
}

/**
 * 对外判题统一入口（预留 Docker 判题机替换接口）。
 * 遍历全部测试用例，逐组比对，遇到第一处不通过即返回，绝不放过错误。
 */
export async function judgeProgram(
  req: JudgeRequest,
): Promise<JudgeOut> {
  const { language, code, testCases, timeLimitMs, memoryLimitMb } = req;
  if (!testCases || testCases.length === 0) {
    return { status: "WA", detail: "缺少测试用例" };
  }
  const dir = fs.mkdtempSync(path.join(TMP, `oj-${crypto.randomUUID()}-`));
  try {
    let runner: { cmd: string; args: string[] };
    if (language === "cpp") {
      const srcFile = path.join(dir, "main.cpp");
      fs.writeFileSync(srcFile, code);
      const binFile = path.join(dir, "main");
      const comp = await compileCpp(srcFile, binFile);
      if (!comp.ok) {
        return { status: "CE", detail: comp.error || "编译错误" };
      }
      runner = { cmd: `${binFile}`, args: [] };
    } else {
      const srcFile = path.join(dir, "main.py");
      fs.writeFileSync(srcFile, code);
      runner = { cmd: "python3", args: [srcFile] };
    }

    for (let i = 0; i < testCases.length; i++) {
      const tc = testCases[i];
      const r = await runOnce(runner.cmd, runner.args, {
        input: tc.input || "",
        timeoutMs: timeLimitMs || 1000,
        memMb: memoryLimitMb || 256,
        dir,
      });
      if (r.timedOut || r.code === 137) {
        return {
          status: "TLE",
          failedCaseIndex: i,
          timeUsedMs: r.timeUsedMs,
          detail: `第 ${i + 1} 组数据运行超时（>${timeLimitMs}ms）`,
        };
      }
      if (r.code !== 0) {
        return {
          status: "RE",
          failedCaseIndex: i,
          detail: (r.stderr || `异常退出 code=${r.code}`).slice(0, 2000),
          output: r.stderr.slice(0, 2000),
        };
      }
      if (norm(r.stdout) !== norm(tc.output)) {
        return {
          status: "WA",
          failedCaseIndex: i,
          expectedOutput: tc.output,
          actualOutput: r.stdout,
          timeUsedMs: r.timeUsedMs,
          detail: `第 ${i + 1} 组输出与期望不符`,
        };
      }
    }
    return { status: "AC", timeUsedMs: 0 };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * 单测单组数据（供出题流水线逐组校验参考代码）。返回是否 AC。
 */
export async function verifyReferenceCode(
  language: "python" | "cpp",
  code: string,
  cases: TestCase[],
  timeLimitMs = 1000,
  memoryLimitMb = 256,
): Promise<JudgeOut> {
  return judgeProgram({
    language,
    code,
    testCases: cases,
    timeLimitMs,
    memoryLimitMb,
  });
}