// 判题沙箱：在受限子进程中编译/运行 C++ 与 Python，逐字节比对输出。
// 通过 Node 直接 fork 独立进程组，自己计时、自己 kill，从而准确区分
// 「超时(TLE)」「崩溃(RE)」「编译错误(CE)」三种情况。
// 未来可用 Docker 判题机替换本模块：保持 runProgram / judgeProgram 入参出参一致即可。
import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import { mkdtempSync, writeFileSync, mkdirSync } from "fs";
import { tmpdir } from "os";
import path from "path";

// ---- 判题并发队列（P1）：限制同机同时判题的进程数，超出排队等待 ----
// 判题是 CPU/IO 密集（g++ 编译、python 运行），与 Web 同机同进程。
// 用信号量限制并发，避免多学生同时提交时 spawn 过多进程拖垮站点。
// 排队通过 Promise await 实现，不阻塞 Node 事件循环，其他请求仍可正常处理。
class Semaphore {
  private count = 0;
  private queue: Array<() => void> = [];
  constructor(private max: number) {}
  async acquire(): Promise<void> {
    if (this.count < this.max) {
      this.count++;
      return;
    }
    await new Promise<void>((resolve) => this.queue.push(resolve));
    this.count++;
  }
  release(): void {
    this.count--;
    const next = this.queue.shift();
    if (next) next();
  }
  /** 当前排队等待数（用于观测/日志）。 */
  get waiting(): number {
    return this.queue.length;
  }
}

const JUDGE_CONCURRENCY = Math.max(1, Number(process.env.JUDGE_CONCURRENCY || 2));
const judgeSem = new Semaphore(JUDGE_CONCURRENCY);

export interface TestCase {
  input: string;
  output: string;
}

export type JudgeStatus = "AC" | "WA" | "TLE" | "RE" | "CE";

export interface RunResult {
  status: JudgeStatus;
  stdout: string;
  stderr: string;
  /** 实际运行耗时（毫秒）。CE 为 0；TLE 为约等于时间上限的值。 */
  timeUsedMs: number;
  /** 给孩子看的友好说明（CE 为语法/编译错误翻译，RE 为崩溃说明） */
  detail?: string;
  /** 命中的测试用例序号（WA 时），0-based */
  caseIndex?: number;
  /** 兼容字段：失败用例序号（0-based） */
  failedCaseIndex?: number;
  /** 兼容字段：实际输出 / 期望输出 */
  actualOutput?: string;
  expectedOutput?: string;
  /** 每个测试点的判定结果（P0：测试点明细） */
  caseResults?: CaseResult[];
}

export interface CaseResult {
  index: number;
  status: "AC" | "WA" | "TLE" | "RE" | "skip";
  timeUsedMs: number;
}

/** 统一末尾换行，避免因换行差异导致误判 */
function norm(s: string): string {
  return s.replace(/\r\n/g, "\n").replace(/\s+$/g, "") + "\n";
}

function makeWorkdir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "judge-"));
  mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * 运行一个已经准备好的命令（C++ 二进制 或 python3 脚本）。
 * 关键点：
 * - 用 setsid 让子进程成为独立进程组组长，超时 kill 时杀整个进程组，
 *   避免子进程（如 python）遗留成孤儿。
 * - 自己计时（start/end），不再依赖 coreutils `timeout` 的退出码语义，
 *   从而可靠区分「被超时杀掉(TLE)」与「自己非零退出/崩溃(RE)」。
 */
function runCmd(
  cwd: string,
  cmd: string[],
  stdinText: string,
  timeLimitMs: number,
  memoryLimitMb?: number,
): Promise<{ code: number | null; signal: NodeJS.Signals | null; stdout: string; stderr: string; elapsedMs: number; timedOut: boolean }> {
  return new Promise((resolve) => {
    // 内存硬限制：仅对"运行学生代码"生效（编译不限制）。
    // 用 bash 包装 ulimit -v（虚拟地址空间上限）+ ulimit -s（栈上限），
    // 防止学生代码（如无限 append、超大 int）把服务器内存耗尽。
    // 下限取 512MB，避免误伤解释器正常启动；exec 替换进程后进程组不变，kill 仍有效。
    let spawnCmd = cmd[0];
    let spawnArgs = cmd.slice(1);
    if (memoryLimitMb && memoryLimitMb > 0) {
      const mb = Math.max(Math.floor(memoryLimitMb) * 2, 512);
      const kb = mb * 1024;
      spawnCmd = "bash";
      spawnArgs = [
        "-c",
        `ulimit -v ${kb} 2>/dev/null; ulimit -s 8192 2>/dev/null; exec "$@"`,
        "bash",
        ...cmd,
      ];
    }
    const child: ChildProcessWithoutNullStreams = spawn(spawnCmd, spawnArgs, {
      cwd,
      // setsid：新建独立进程组，便于整组回收
      detached: true,
      env: {
        ...process.env,
        HOME: cwd,
        PYTHONIOENCODING: "utf-8",
      },
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    child.stdout.on("data", (d) => {
      stdout += d.toString();
      // 输出爆炸保护：超过 16MB 直接杀掉，按 RE 处理
      if (stdout.length > 16 * 1024 * 1024) {
        timedOut = false;
        killGroup();
        finish(null, "SIGXOUT" as unknown as NodeJS.Signals);
      }
    });
    child.stderr.on("data", (d) => {
      stderr += d.toString();
      if (stderr.length > 4 * 1024 * 1024) {
        killGroup();
        finish(null, "SIGXERR" as unknown as NodeJS.Signals);
      }
    });

    const start = Date.now();

    function killGroup() {
      try {
        // -child.pid：杀掉整个进程组（含子进程派生的进程）
        process.kill(-child.pid!, "SIGKILL");
      } catch {
        try {
          child.kill("SIGKILL");
        } catch {
          /* 已退出 */
        }
      }
    }

    function finish(code: number | null, signal: NodeJS.Signals | null) {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      const elapsedMs = Date.now() - start;
      resolve({ code, signal, stdout, stderr, elapsedMs, timedOut });
    }

    timer = setTimeout(() => {
      timedOut = true;
      killGroup();
    }, timeLimitMs);

    child.on("error", (e) => {
      finish(null, null);
      stderr += `\n[启动失败] ${e.message}`;
    });

    child.on("close", (code, signal) => {
      finish(code, signal);
    });

    try {
      child.stdin.write(stdinText);
      child.stdin.end();
    } catch {
      /* stdin 可能已关闭 */
    }
  });
}

/** Python 语法预检：用 py_compile 编译，语法错误返回 CE 并附少儿化中文提示 */
async function pythonSyntaxCheck(file: string): Promise<RunResult | null> {
  const cwd = path.dirname(file);
  const r = await runCmd(cwd, ["python3", "-m", "py_compile", file], "", 15000);
  // py_compile 成功：退出码 0，无输出
  if (r.code === 0) return null;
  return {
    status: "CE",
    stdout: r.stdout,
    stderr: r.stderr,
    timeUsedMs: 0,
    detail: translatePythonSyntaxError(r.stderr),
  };
}

/** 把 Python SyntaxError 翻译成孩子能懂的中文，并保留行号 */
export function translatePythonSyntaxError(stderr: string): string {
  const text = stderr || "";
  // 隐藏临时路径，只保留文件名行号
  const cleaned = text
    .replace(/File ".*?[\\/]([^"\\/]+)", line (\d+)/g, '文件 "$1"，第 $2 行')
    .replace(/File ".*?", line (\d+)/g, "第 $1 行");

  const lineMatch = text.match(/line (\d+)/);
  const line = lineMatch ? `第 ${lineMatch[1]} 行` : "";
  let reason = "语法写错啦，检查一下标点和缩进。";

  if (/expected ':'/i.test(text) || /invalid syntax/i.test(text)) {
    reason = `少了一个冒号「:」或有多余的符号。${line ? line + "附近，" : ""}if / for / while / def / else 这些行的结尾都要加冒号「:」。`;
  } else if (/expected an indented block/i.test(text) || /unexpected indent/i.test(text) || /indent/i.test(text)) {
    reason = `缩进不对。${line ? line + " " : ""}循环、判断、函数里面的代码要往里缩进（按 4 个空格）。`;
  } else if(/unterminated string literal/i.test(text) || /EOL while scanning string literal/i.test(text)) {
    reason = `字符串的引号没配平。${line ? line + " " : ""}检查是不是漏写了开头或结尾的引号。`;
  } else if (/unexpected EOF/i.test(text) || /EOF while parsing/i.test(text)) {
    reason = `括号没配平或代码没写完。${line ? line + " " : ""}检查 ( )、[ ]、{ } 是否都成对出现。`;
  } else if (/invalid character/i.test(text)) {
    reason = `用了中文标点。${line ? line + " " : ""}逗号、括号、冒号、引号都要用英文半角符号，不能用中文的，。：（）“”。`;
  } else if (/cannot assign to/i.test(text)) {
    reason = `赋值写错啦。${line ? line + " " : ""}等号「=」左边只能是变量名。`;
  } else if (/name '.*' is not defined/i.test(text) || /undefined/i.test(text)) {
    // NameError 属运行期，语法预检一般不会到这；兜底
    reason = `有名字没定义就用了。${line ? line + " " : ""}检查变量是不是先赋值再使用、有没有拼写错误。`;
  }

  return `Python 编译错误（CE）：${reason}\n\n原始提示：\n${cleaned.trim()}`;
}

/** 编译 C++；成功返回可执行文件路径，失败返回 CE 结果 */
async function compileCpp(sourceFile: string): Promise<{ bin: string } | RunResult> {
  const cwd = path.dirname(sourceFile);
  const bin = path.join(cwd, "a.out");
  const r = await runCmd(cwd, ["g++", "-O2", "-std=c++17", "-o", bin, sourceFile], "", 30000);
  if (r.code === 0) return { bin };
  const msg = r.stderr
    .replace(new RegExp(sourceFile, "g"), "你的代码.cpp")
    .replace(/error:/g, "错误：")
    .trim();
  return {
    status: "CE",
    stdout: r.stdout,
    stderr: r.stderr,
    timeUsedMs: 0,
    detail: `C++ 编译错误（CE）：编译器没看懂你的代码，按下面提示修改后再提交。\n\n${msg}`,
  };
}

/**
 * 判一道编程题。
 * @returns status + 友好 detail；AC/WA/TLE/RE 均带真实 timeUsedMs
 */
export async function judgeProgram(opts: {
  language: "cpp" | "python";
  code: string;
  testCases: TestCase[];
  timeLimitMs: number;
  memoryLimitMb?: number;
}): Promise<RunResult> {
  await judgeSem.acquire();
  try {
    return await judgeProgramInner(opts);
  } finally {
    judgeSem.release();
  }
}

async function judgeProgramInner(opts: {
  language: "cpp" | "python";
  code: string;
  testCases: TestCase[];
  timeLimitMs: number;
  memoryLimitMb?: number;
}): Promise<RunResult> {
  const { language, code, testCases, timeLimitMs, memoryLimitMb } = opts;
  const cwd = makeWorkdir();
  const limit = Math.max(200, Number(timeLimitMs) || 1000);

  let runCmdSpec: string[] | null = null;

  if (language === "cpp") {
    const src = path.join(cwd, "main.cpp");
    writeFileSync(src, code);
    const compiled = await compileCpp(src);
    if ("status" in compiled) return compiled; // CE
    runCmdSpec = [compiled.bin];
  } else {
    const src = path.join(cwd, "main.py");
    writeFileSync(src, code);
    // P1-2：Python 先做语法预检，语法错误判 CE（与 C++ 一致）
    const synErr = await pythonSyntaxCheck(src);
    if (synErr) return synErr;
    runCmdSpec = ["python3", "-I", "-S", src];
  }

  let maxTime = 0;
  const caseResults: CaseResult[] = [];
  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    const r = await runCmd(cwd, runCmdSpec, tc.input, limit, memoryLimitMb);
    maxTime = Math.max(maxTime, r.elapsedMs);

    // P1-1：超时被杀 → TLE（不是 RE）
    if (r.timedOut) {
      caseResults.push({ index: i, status: "TLE", timeUsedMs: r.elapsedMs });
      for (let j = i + 1; j < testCases.length; j++) caseResults.push({ index: j, status: "skip", timeUsedMs: 0 });
      return {
        status: "TLE",
        stdout: r.stdout,
        stderr: r.stderr,
        timeUsedMs: r.elapsedMs,
        caseIndex: i,
        failedCaseIndex: i,
        actualOutput: r.stdout,
        caseResults,
        detail: `时间到啦！你的程序在第 ${i + 1} 组数据上跑得太慢，超过了 ${(limit / 1000).toFixed(1)} 秒。\n想想有没有更快的办法——比如能不能让每个数只被看一遍、循环里有没有重复做的事？`,
      };
    }

    // P1-1：非零退出 / 被信号杀（非超时）→ RE（运行错误）
    if (r.code !== 0 || r.signal) {
      caseResults.push({ index: i, status: "RE", timeUsedMs: r.elapsedMs });
      for (let j = i + 1; j < testCases.length; j++) caseResults.push({ index: j, status: "skip", timeUsedMs: 0 });
      const why = r.signal
        ? r.signal === "SIGSEGV"
          ? "访问了不该访问的内存（数组越界最常见）"
          : r.signal === "SIGFPE"
            ? "做了非法的数学运算（比如除以 0）"
            : `程序异常退出（信号 ${String(r.signal)}）`
        : "程序中途出错退出";
      return {
        status: "RE",
        stdout: r.stdout,
        stderr: r.stderr,
        timeUsedMs: r.elapsedMs,
        caseIndex: i,
        failedCaseIndex: i,
        caseResults,
        detail: `程序运行出错啦（RE）：第 ${i + 1} 组数据时，${why}。\n检查一下数组下标范围、有没有除以 0、变量有没有正确初始化。`,
      };
    }

    // 输出比对
    if (norm(r.stdout) !== norm(tc.output)) {
      caseResults.push({ index: i, status: "WA", timeUsedMs: r.elapsedMs });
      for (let j = i + 1; j < testCases.length; j++) caseResults.push({ index: j, status: "skip", timeUsedMs: 0 });
      return {
        status: "WA",
        stdout: r.stdout,
        stderr: r.stderr,
        timeUsedMs: r.elapsedMs,
        caseIndex: i,
        failedCaseIndex: i,
        actualOutput: r.stdout,
        expectedOutput: tc.output,
        caseResults,
        detail: `第 ${i + 1} 组测试用例答案不对。\n你的输出：\n${r.stdout.trim() || "(空)"}\n正确输出：\n${tc.output.trim() || "(空)"}`,
      };
    }

    caseResults.push({ index: i, status: "AC", timeUsedMs: r.elapsedMs });
  }

  return { status: "AC", stdout: "", stderr: "", timeUsedMs: maxTime, caseResults };
}

/**
 * 「我来动手试试」：编译/语法预检 + 用学生手动输入的 stdin 运行一次，
 * 把真实输出返回给学生看（不判 AC/WA，只让孩子直观看到 cin>>/input() 的数据从哪来）。
 * 返回：status（AC=顺利跑完 / CE / RE / TLE）+ 实际 stdout / stderr / 耗时。
 */
export async function runProgramOnce(opts: {
  language: "cpp" | "python";
  code: string;
  stdin: string;
  timeLimitMs: number;
  memoryLimitMb?: number;
}): Promise<RunResult> {
  await judgeSem.acquire();
  try {
    return await runProgramOnceInner(opts);
  } finally {
    judgeSem.release();
  }
}

async function runProgramOnceInner(opts: {
  language: "cpp" | "python";
  code: string;
  stdin: string;
  timeLimitMs: number;
  memoryLimitMb?: number;
}): Promise<RunResult> {
  const { language, code, stdin, timeLimitMs, memoryLimitMb } = opts;
  const cwd = makeWorkdir();
  const limit = Math.max(200, Number(timeLimitMs) || 1000);

  let runCmdSpec: string[] | null = null;
  if (language === "cpp") {
    const src = path.join(cwd, "main.cpp");
    writeFileSync(src, code);
    const compiled = await compileCpp(src);
    if ("status" in compiled) return compiled; // CE
    runCmdSpec = [compiled.bin];
  } else {
    const src = path.join(cwd, "main.py");
    writeFileSync(src, code);
    const synErr = await pythonSyntaxCheck(src);
    if (synErr) return synErr; // CE
    runCmdSpec = ["python3", "-I", "-S", src];
  }

  const r = await runCmd(cwd, runCmdSpec, stdin, limit, memoryLimitMb);
  if (r.timedOut) {
    return {
      status: "TLE",
      stdout: r.stdout,
      stderr: r.stderr,
      timeUsedMs: r.elapsedMs,
      detail: `运行超时了（超过 ${(limit / 1000).toFixed(1)} 秒）。可能是死循环，检查一下循环条件会不会一直成立～`,
    };
  }
  if (r.code !== 0 || r.signal) {
    const why = r.signal
      ? r.signal === "SIGSEGV"
        ? "数组越界（访问了不该访问的内存）"
        : r.signal === "SIGFPE"
          ? "非法的数学运算（比如除以 0）"
          : `程序异常退出（信号 ${String(r.signal)}）`
      : "程序中途出错退出";
    return {
      status: "RE",
      stdout: r.stdout,
      stderr: r.stderr,
      timeUsedMs: r.elapsedMs,
      detail: `程序运行出错：${why}。检查数组下标、有没有除以 0、变量有没有初始化。`,
    };
  }
  return { status: "AC", stdout: r.stdout, stderr: r.stderr, timeUsedMs: r.elapsedMs };
}

/**
 * 供出题引擎验证参考代码：编译 + 对全部测试用例实跑。
 * 返回与旧接口一致的结构（status / failedCaseIndex / detail）。
 */
export async function verifyReferenceCode(
  language: "cpp" | "python",
  code: string,
  testCases: TestCase[],
  timeLimitMs: number,
  _memoryLimitMb?: number,
): Promise<RunResult> {
  return judgeProgram({
    language,
    code,
    testCases,
    timeLimitMs,
  });
}
