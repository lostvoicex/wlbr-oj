/**
 * AI 出题引擎（服务端专用）。三段独立 LLM 调用（单选15 / 判断10 / 编程2）,
 * 严格 JSON 输出 + 容错解析 + 入库前自动验证流水线（结构校验 / 沙箱实跑 / 难度超纲检测）。
 */
import { chat, LlmError } from "./llm";
import { getStore } from "./db";
import { verifyReferenceCode } from "./judge";
import { isValidMultiKey, normalizeMultiAnswer } from "./answers";

export type GenType = "choice" | "multi" | "judge" | "program";

export interface GenOptions {
  knowledgePoint: string;
  difficulty: number; // 1-5
  language: "cpp" | "python" | "both";
  teacherId: number;
  headers?: Record<string, string>;
  /** 对标考级体系：none/gesp-cpp/gesp-python/cle-cpp */
  examSys?: string;
  /** 考级级别 1-8 */
  examLevel?: number;
  /** 题型数量覆盖（默认 单选15/判断10/编程2） */
  batchCounts?: Partial<Record<GenType, number>>;
  /** 可选：教案/课件解析出的纯文本，AI 据此出当堂课的练习题 */
  lessonText?: string;
  /** 可选：老师用自然语言描述的出题要求 */
  description?: string;
  /** 题目风格：story=故事化（默认）/ luogu=洛谷竞赛风格（原创，非抄袭真题） */
  style?: "story" | "luogu";
  /** 可选：实时进度日志回调（用于 SSE 流式展示验题过程） */
  onProgress?: GenProgress;
}

export interface GenResult {
  inserted: QuestionResult[];
  failures: FailResult[];
}

interface QuestionResult {
  id?: number;
  type: GenType;
  title: string;
  reason?: string;
  difficulty?: number;
  language?: string;
  exam_ref?: string;
}

/** 出题流水线实时日志：level=info 过程 / ok 通过入库 / fail 打回重生 / done 汇总 */
export interface GenLog {
  level: "info" | "ok" | "fail" | "done";
  text: string;
}
export type GenProgress = (log: GenLog) => void;

interface FailResult {
  type: GenType;
  title?: string;
  reason: string;
}

const SCENES = [
  "游戏闯关",
  "宠物养成",
  "校园生活",
  "运动竞技",
  "零食商店",
  "科幻冒险",
  "动物世界",
  "数字谜题",
];
const DIFF_RULES = [
  "",
  "难度1=仅顺序结构：变量、输入输出、算术运算、数据类型，绝对不许出现循环/数组/函数",
  "难度2=if 分支 或 单层循环（两者只用一个，不叠加），不许出现数组/函数/嵌套循环",
  "难度3=循环+分支组合、数组/列表遍历查找、简单函数，不许出现嵌套循环",
  "难度4=嵌套循环、字符串处理、枚举模拟",
  "难度5=排序查找、计数统计、简单递归",
];

// ---------- 对标考级（GESP / CLE） ----------
const EXAM_INFO: Record<
  string,
  { cn: string; year: string; desc: string }
> = {
  "gesp-cpp": {
    cn: "GESP C++",
    year: "GESP（CCF 编程能力等级认证）自 2023 年起开考，C++ 共 1-8 级",
    desc: "一级：顺序结构、变量、输入输出、算术运算；二级：在乙上增加 if 分支与单层循环；三级：增加数组/列表遍历与查找、简单函数；四级：嵌套循环、字符串处理、枚举模拟；五级：排序、计数统计、较复杂模拟；六级及以上：递归、更复杂算法",
  },
  "gesp-python": {
    cn: "GESP Python",
    year: "GESP（CCF 编程能力等级认证）自 2023 年起开考，Python 共 1-8 级",
    desc: "一级：顺序结构、变量、输入输出、算术运算；二级：if 分支与单层循环；三级：列表遍历与简单函数；四级：嵌套循环、字符串处理；五级：排序、计数统计；六级及以上：递归、更复杂算法",
  },
  "cle-cpp": {
    cn: "CLE C 语言",
    year: "中国电子学会（CLE）青少年软件编程等级考试之 C 语言（C 语言共 1-10 级）",
    desc: "一级：程序的顺序结构、变量与基本数据类型、输入输出、算术运算；二级：if 分支与 switch、单层循环；三级：数组、字符串处理、指针初步、函数初步；四级：函数与递归初步、结构体、指针、文件读写概念；五级：稍复杂的算法与综合应用；六级及以上：更深入的指针/结构体、算法与数据结构运用",
  },
  "cle-py": {
    cn: "CLE Python",
    year: "中国电子学会（CLE）青少年软件编程等级考试之 Python（Python 共 1-6 级）",
    desc: "一级：turtle 海龟绘图基础（坐标系、前进/左转右转）、print/input 基本输入输出、变量与简单运算、字符串初步；二级：在乙上增加 if 分支、for/while 简单循环；三级：列表与字符串常用操作、嵌套循环；四级：函数的定义与调用、字典初步、字符串方法；五级：二维列表、综合算法与工程化较复杂逻辑；六级：进阶算法与数据结构运用。注意：本系统是文本编程 OJ、无 turtle 绘图运行环境，凡涉及 turtle 绘图的一级考点（如画方形/画线）一律不考绘图实操题，转为同难度的输入输出、计算、坐标/坐标变换概念或据输入生成图像形状描述题，使考点与难度相当且可判题；绝不超纲引入高级考点",
  },
  // ---------- 比赛 / 竞赛集训体系（category=contest） ----------
  "csp-j": {
    cn: "CSP-J 入门组",
    year: "CSP-J（CCF 非专业级软件能力认证·入门组），面向初学者的信息学奥赛入门赛事",
    desc: "顺序/分支/循环结构、数组与字符串、简单模拟与枚举、基础数学（约数、质数、最大公约数）、简单排序与查找、基础递推；题面偏竞赛风格、数据范围明确、注重边界与复杂度意识",
  },
  "csp-s": {
    cn: "CSP-S 提高组",
    year: "CSP-S（CCF 非专业级软件能力认证·提高组），信息学奥赛提高级赛事",
    desc: "递归与分治、深度/广度优先搜索、简单动态规划、贪心、二分答案、并查集、树与图的基础算法、前缀和与差分；题面竞赛风格、强调算法正确性与时空复杂度",
  },
  noip: {
    cn: "NOIP 全国青少年信息学奥林匹克联赛",
    year: "NOIP（全国青少年信息学奥林匹克联赛），分入门/提高组，注重算法综合能力",
    desc: "模拟、枚举、排序、搜索、动态规划、贪心、图论基础、数论基础与高精度；题目情境完整、输入输出规范、测试用例覆盖边界",
  },
  lanqiao: {
    cn: "蓝桥杯青少组",
    year: "蓝桥杯全国软件和信息技术专业人才大赛·青少组，含 Scratch/Python/C++ 等科目",
    desc: "顺序/循环/分支、数组列表、字符串处理、简单函数与递归、枚举模拟、基础数学与简单算法；题目由易到难、注重编程思维与动手能力",
  },
};

/** 规则兜底生成的 exam_ref（AI 未给出时使用） */
function fallbackExamRef(opts: GenOptions): string | null {
  if (!opts.examSys || opts.examSys === "none") return null;
  const info = EXAM_INFO[opts.examSys];
  if (!info) return null;
  const level = opts.examLevel ? ` ${opts.examLevel} 级` : "";
  return `参考 ${info.cn}${level} · 考点：${opts.knowledgePoint}`;
}

/** 落库用的考级字段（exam_sys / exam_level），未对标返回 null */
function examFields(opts: GenOptions): { exam_sys: string | null; exam_level: number | null } {
  if (!opts.examSys || opts.examSys === "none") return { exam_sys: null, exam_level: null };
  return { exam_sys: opts.examSys, exam_level: opts.examLevel ?? null };
}

/** 考级要求段（注入 prompt），并要求每题输出 exam_ref */
function examPrompt(opts: GenOptions): string {
  if (!opts.examSys || opts.examSys === "none") return "";
  const info = EXAM_INFO[opts.examSys];
  if (!info) return "";
  const level = opts.examLevel ? `第 ${opts.examLevel} 级` : "";
  return [
    `本批题目【对标 ${info.cn}${opts.examLevel ? ` ${opts.examLevel} 级` : ""}】。`,
    `考级背景：${info.year}。`,
    `请严格按该校级该级别的真实考点范围、题型风格与难度系数出题（例如该级别常考顺序结构/输入输出/基本运算，就只考这些，绝不超纲，不要引入高级考点）。该级别考点参考：${info.desc}。`,
    `题面仍须故事化、少儿友好，保持原有出题风格。`,
  ].join("\n");
}

/** 教案/课件与教学描述段（注入 prompt），让 AI 依据当堂课内容出题 */
function lessonPrompt(opts: GenOptions): string {
  const parts: string[] = [];
  if (opts.lessonText && opts.lessonText.trim()) {
    parts.push(
      "【当堂课教案/课件内容】以下是老师本堂课的教案或课件文字，请【严格依据】其中讲解的知识点、概念、例题与所达到的深度来出题，使题目精准贴合当堂课教学内容，不要超出教案范围：\n" +
        opts.lessonText.trim(),
    );
  }
  if (opts.description && opts.description.trim()) {
    parts.push("【老师补充出题要求】请同时满足老师的这些描述：" + opts.description.trim());
  }
  return parts.join("\n\n");
}

// ---------- JSON 容错解析 ----------
function extractJson(text: string): unknown {
  let s = text.trim();
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
  const first = s.search(/[\[{]/);
  if (first < 0) throw new Error("未找到 JSON 数组/对象");
  s = s.slice(first);
  // 平衡括号截取
  const stack: string[] = [];
  let end = -1;
  const pairs: Record<string, string> = { "[": "]", "{": "}" };
  const openers = new Set(["["]);
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "[" || ch === "{") stack.push(pairs[ch]);
    else if (ch === "]" || ch === "}") {
      if (stack.length && stack[stack.length - 1] === ch) {
        stack.pop();
        if (stack.length === 0) {
          end = i + 1;
          break;
        }
      } else {
        throw new Error("JSON 括号不匹配");
      }
    }
    void openers;
  }
  if (end < 0) throw new Error("JSON 未闭合");
  let json = s.slice(0, end);
  // 去掉尾逗号
  json = json.replace(/,\s*([\]}])/g, "$1");
  return JSON.parse(json);
}

// ---------- 字段规整 ----------
function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function str(v: unknown): string {
  return typeof v === "string" ? (v as string).trim() : "";
}

// ---------- 难度超纲检测 ----------
function checkOverScope(
  language: string,
  code: string,
  difficulty: number,
): string | null {
  if (difficulty >= 5) return null;
  if (!code || typeof code !== "string" || !code.trim()) return null;
  const cpp = language === "cpp";
  const loopRe = cpp
    ? /\b(for|while)\s*\(/g
    : /^\s*(for|while)\s[^\n:]*/gm;
  const loopNum = (code.match(loopRe) || []).length;
  const arrayRe = cpp
    ? /(?:\[[^]]*\]|vector\s*<|array<|int\s+\w+\s*\[)/
    : /\[[^\]]*\]|\blist\s*\(|\b\[\s*(?=\w)/;
  const hasArray = arrayRe.test(code);
  const fnRe = cpp
    ? /(?:^|\n)\s*(int|long|double|float|void|char|bool|string)\s+(?!main\b)\w+\s*\([^)]*\)\s*\{/
    : /^\s*def\s+(?!main\b)\w+\s*\(/m;

  const d1 = difficulty === 1;
  const d2 = difficulty === 2;
  const d3 = difficulty === 3;

  if (loopNum >= 1 && d1) return "难度1出现循环，超纲";
  if (loopNum >= 2 && (d1 || d2 || d3)) return "出现嵌套循环，超出当前难度锚定表";
  if (hasArray && (d1 || d2)) return "出现数组/列表，超出当前难度锚定表";
  if (fnRe.test(code) && (d1 || d2)) return "出现函数定义，超出当前难度锚定表";
  return null;
}

function normalizeAnswer(v: unknown, type: GenType): string {
  if (type === "judge") return str(v) === "true" || v === true ? "true" : "false";
  if (type === "multi") return normalizeMultiAnswer(Array.isArray(v) ? v.map(String) : str(v));
  return str(v).toUpperCase();
}

// ---------- 单题型生成 ----------
/** 单次 LLM 调用生成 count 道题（count 已由外层分批控制为小批量）。 */
async function callOnce(
  type: GenType,
  opts: GenOptions,
  count: number,
  headers?: Record<string, string>,
): Promise<unknown[]> {
  const langCn =
    opts.language === "cpp"
      ? "C++"
      : opts.language === "python"
        ? "Python"
        : "C++ 或 Python";
  const scenePool = SCENES.slice()
    .sort(() => Math.random() - 0.5)
    .join("、");

  const isExam = !!opts.examSys && opts.examSys !== "none" && !!EXAM_INFO[opts.examSys];
  const isLuogu = opts.style === "luogu";
  const base = [
    "你是少儿编程培训机构 OJ 的出题老师，面向 9~12 岁、三年级以上学生。",
    `本批出【${typeLabel(type)}】共 ${count} 道。语言方向：${langCn}；知识点：${opts.knowledgePoint}。`,
    `严格按难度锚定表，不准超纲：${DIFF_RULES[opts.difficulty]}`,
    examPrompt(opts),
    lessonPrompt(opts),
    isLuogu
      ? "题面采用【洛谷竞赛风格】：以清晰的算法/编程任务为核心，表达简洁严谨、竞赛化，可带轻度情境但不强制故事化；数据范围与边界必须明确。【必须原创】，不得抄袭或改写任何真实洛谷题目，仅借鉴其题型风格与严谨表达。"
      : `题面必须故事化，从以下场景随机挑选并做组合，尽量新颖：${scenePool}。`,
    "【铁律】每次出的题必须与常见套路不同：换故事、换数据、换问法；禁止只替换人名物品名的‘换皮’题。同一批内题目彼此不同。",
    isExam
      ? `本批对标考级的体系与级别已由系统确定，你【不要】输出 exam_ref 字段（系统会按所选体系自动生成统一的考级标签）。请严格贴合【${EXAM_INFO[opts.examSys!].cn}${opts.examLevel ? ` ${opts.examLevel} 级` : ""}】的真实考点出题。`
      : "本批不做考级对标，你【不要】输出 exam_ref 字段，也不要在题面/标题/解析里出现任何考级、GESP、CLE、等级考试字样。",
    "只输出严格 JSON，不要输出任何其他文字、注释或 markdown 围栏。",
  ].join("\n");

  let shapePrompt = "";
  if (type === "choice") {
    shapePrompt = `输出格式：
{"questions":[{"title":"≤12字小标题","stem":"${isLuogu ? "竞赛风格题干（简洁严谨）+最后给出设问" : "故事化题面+最后给出设问"}","options":["A. ...","B. ...","C. ...","D. ..."],"answer":"A 或B或C或D","analysis":"解析：说清正确思路，并逐一指出每个错误选项各自对应的初学者常见误区（如把赋值=当成比较==、循环边界多/少一次、变量未初始化等）"}]}
要求：四选项必须齐全且格式为字母+.空格+内容；正确选项位置随机分布；每个错误选项必须对应一个真实常见误区并在解析中点名。`;
  } else if (type === "multi") {
    shapePrompt = `输出格式：
{"questions":[{"title":"≤12字小标题","stem":"${isLuogu ? "竞赛风格题干+最后明确说明‘多选’" : "故事化题面+最后明确说明‘多选’"}","options":["A. ...","B. ...","C. ...","D. ..."],"answer":["A","C"],"analysis":"解析：逐项说明每个选项为什么正确或错误，并点出对应误区"}]}
要求：四选项必须齐全且格式为字母+.空格+内容；答案必须包含 2 或 3 个不同字母，禁止单答案或四个全选；answer 输出字母数组；正确选项位置随机分布；解析必须覆盖 A-D 每一项。`;
  } else if (type === "judge") {
    shapePrompt = `输出格式：
{"questions":[{"title":"≤10字小标题","stem":"判断陈述题","answer":true,"analysis":"解析：说明为什么对/错，点出涉及的易混概念或边界条件"}]}
要求：约一半对一半错、顺序打乱；考的是易混淆概念/常见误区/边界条件；禁止措辞文字游戏（不能玩‘都/不得不’之类的文字把戏）。answer 用布尔 true 或 false。`;
  } else {
    const syntaxBound: Record<number, string> = {
      1: "只能用顺序结构：变量定义、输入、输出、加/减/乘/除算术运算、数据类型。严格禁止任何循环/数组/列表/函数。",
      2: "只允许使用一个单层循环（for/while）或一个 if 分支，二者不可叠加；严格禁止数组/列表、禁止定义函数、禁止嵌套循环。",
      3: "允许循环与分支组合、数组/列表的遍历与查找、简单函数（无递归）；禁止嵌套循环。",
      4: "允许嵌套循环、字符串处理、枚举/模拟；禁止递归。",
      5: "允许排序、计数统计、简单递归。",
    } as const;
    shapePrompt = `输出格式：
{"questions":[{"title":"≤12字小标题","stem":"故事化题面（含输入输出说明与数据范围）","input_format":"第一行/之后若干行输入格式","output_format":"输出格式","samples":[{"input":"样例1输入","output":"样例1输出"},{"input":"样例2输入","output":"样例2输出"}],"test_cases":[{"input":"普通用例1","output":"期望1"},{"input":"边界用例2","output":"期望2"},{"input":"关键用例3","output":"期望3"}],"reference_code":"目标语言的完整参考解答代码","hints":"不给完整答案的提示思路"}]}
要求：samples 恰好2组、test_cases 恰好3组（覆盖普通情况/边界：0、1、最大值、空、特殊情况）；reference_code 必须是 ${langCn} 完整可运行代码，且【语法严格限制在本题难度范围】：${syntaxBound[opts.difficulty]}。宁可写更朴素简单的解法，也绝不使用超出难度的语法；每个测试用例的输出必须与 reference_code 实际运行结果完全一致（逐字节）。每题 time_limit_ms=1000, memory_limit_mb=256。`;
    if (isLuogu) {
      shapePrompt += `\n【洛谷风格排版】stem 只包含两部分：①简洁严谨、竞赛化的"题目描述"（不强制故事化，突出算法任务本身）；②"数据范围与提示"（明确各变量取值范围与边界）。注意：输入格式与输出格式【不要】写进 stem，请分别填到 input_format/output_format 字段，系统会自动拼接展示，避免重复。`;
    }
  }

  const res = await chat({
    system: base,
    messages: [
      {
        role: "user",
        content: `现在请生成符合要求的 ${count} 道【${typeLabel(type)}】题目。\n` + shapePrompt,
      },
    ],
    temperature: 0.92,
    headers,
    // 必须足够大：若输出被 max_tokens 截断，JSON 不闭合、extractJson 抛"JSON 未闭合"，
    // 整批解析失败→反复重试→0 入库（表现为"一直在验证却不出题"）。分批后单批输出可控，8192 对单批充足。
    maxTokens: 8192,
  });

  const data = extractJson(res);
  const list = (data as { questions?: unknown[] })?.questions;
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error("JSON 中缺少 questions 数组");
  }
  return list;
}

/**
 * 按题型生成目标数量题目，内部拆成小批量多次调用 LLM。
 * 目的：单批题少 → 单次请求返回更快、进度日志更密集、单批失败只影响该批，
 * 避免一次性让 LLM 生成几十道题（尤其 PPT 全文 prompt）导致长时间无响应、看似卡死。
 */
async function callType(
  type: GenType,
  opts: GenOptions,
  headers?: Record<string, string>,
): Promise<unknown[]> {
  const total = opts.batchCounts?.[type] ?? (type === "choice" ? 15 : type === "multi" ? 10 : type === "judge" ? 10 : 2);
  const batchSize = type === "program" ? 1 : 5; // 编程题输出大，一次 1 道最稳
  const batches = Math.max(1, Math.ceil(total / batchSize));
  const all: unknown[] = [];
  for (let b = 0; b < batches; b++) {
    const batchCount = Math.min(batchSize, total - b * batchSize);
    if (batchCount <= 0) break;
    if (batches > 1) {
      opts.onProgress?.({
        level: "info",
        text: `[${typeLabel(type)}] 第 ${b + 1}/${batches} 批（${batchCount} 道）生成中…`,
      });
    }
    const items = await callOnce(type, opts, batchCount, headers);
    all.push(...items);
  }
  return all;
}

function typeLabel(t: GenType): string {
  return t === "choice" ? "单选题" : t === "multi" ? "多选题" : t === "judge" ? "判断题" : "编程题";
}

/** 结构校验：通过返回 {ok,row?,reason?} */
function validateItem(
  type: GenType,
  raw: Record<string, unknown>,
  opts: GenOptions,
): { ok: boolean; row?: Record<string, unknown>; reason?: string } {
  if (type === "choice" || type === "multi") {
    const title = str(raw.title);
    const stem = str(raw.stem);
    const options = arr(raw.options).map(str);
    const answer = normalizeAnswer(raw.answer, type);
    const analysis = str(raw.analysis);
    if (!stem || options.length !== 4)
      return { ok: false, reason: "缺少题面或选项不足4个" };
    if (type === "choice" && !["A", "B", "C", "D"].includes(answer))
      return { ok: false, reason: `答案不在 A-D：${answer}` };
    if (type === "multi" && !isValidMultiKey(answer, options.length))
      return { ok: false, reason: `多选答案须为 2-3 个不重复的 A-D 选项：${answer}` };
    if (!analysis) return { ok: false, reason: "缺少解析" };
    return {
      ok: true,
      row: {
        type,
        language: opts.language,
        knowledge_point: opts.knowledgePoint,
        difficulty: opts.difficulty,
        title: title || stem.slice(0, 12),
        stem,
        options,
        answer,
        analysis,
        exam_ref: fallbackExamRef(opts) || undefined,
        exam_sys: examFields(opts).exam_sys,
        exam_level: examFields(opts).exam_level,
      },
    };
  }

  if (type === "judge") {
    const stem = str(raw.stem);
    const answer = normalizeAnswer(raw.answer, "judge");
    const analysis = str(raw.analysis);
    if (!stem) return { ok: false, reason: "缺少题面" };
    if (!["true", "false"].includes(answer))
      return { ok: false, reason: "判断题答案须为 true/false" };
    if (!analysis) return { ok: false, reason: "缺少解析" };
    return {
      ok: true,
      row: {
        type: "judge",
        language: opts.language === "both" ? "both" : opts.language,
        knowledge_point: opts.knowledgePoint,
        difficulty: opts.difficulty,
        title: str(raw.title) || stem.slice(0, 10),
        stem,
        options: [],
        answer,
        analysis,
        exam_ref: fallbackExamRef(opts) || undefined,
        exam_sys: examFields(opts).exam_sys,
        exam_level: examFields(opts).exam_level,
      },
    };
  }

  // program
  const stem = str(raw.stem);
  const inputFormat = str(raw.input_format);
  const outputFormat = str(raw.output_format);
  const ref = str(raw.reference_code);
  const samples = arr(raw.samples).map((s) => ({
    input: str((s as Record<string, unknown>).input),
    output: str((s as Record<string, unknown>).output),
  }));
  const cases = arr(raw.test_cases)
    .filter((c) => c && typeof c === "object")
    .map((c) => ({
      input: str((c as Record<string, unknown>).input),
      output: str((c as Record<string, unknown>).output),
    }));
  const targetLang: "cpp" | "python" =
    opts.language === "python" ? "python" : "cpp";
  if (!stem || !ref) return { ok: false, reason: "缺少题面或参考代码" };
  if (!inputFormat || !outputFormat)
    return { ok: false, reason: "缺少输入/输出格式说明" };
  if (samples.length < 2)
    return { ok: false, reason: "样例需2组" };
  if (cases.length < 3)
    return { ok: false, reason: "测试用例需3组" };
  return {
    ok: true,
    row: {
      type: "program",
      language: opts.language === "both" ? "both" : targetLang,
      knowledge_point: opts.knowledgePoint,
      difficulty: opts.difficulty,
      title: str(raw.title) || stem.slice(0, 12),
      stem: `${stem}\n\n**输入格式**\n${inputFormat}\n\n**输出格式**\n${outputFormat}`,
      options: [],
      answer: "",
      analysis: `参考思路：${str(raw.hints)}`,
      reference_code: ref,
      test_cases: [...samples, ...cases],
      time_limit_ms: 1000,
      memory_limit_mb: 256,
      exam_ref: fallbackExamRef(opts) || undefined,
      exam_sys: examFields(opts).exam_sys,
      exam_level: examFields(opts).exam_level,
    },
  };
}

/** 入库前自动验证流水线 + 入库；通过 onProgress 实时汇报每一步 */
async function validateAndInsert(
  type: GenType,
  raw: Record<string, unknown>,
  opts: GenOptions,
): Promise<QuestionResult | null> {
  const title = str(raw.title) || str(raw.stem).slice(0, 12) || "(无题)";
  const log = (level: GenLog["level"], text: string) =>
    opts.onProgress?.({ level, text });
  const typeName = type === "choice" ? "单选" : type === "multi" ? "多选" : type === "judge" ? "判断" : "编程";

  log("info", `[${typeName}] 《${title}》开始结构校验…`);
  const v = validateItem(type, raw, opts);
  if (!v.ok) {
    log("fail", `[${typeName}] 《${title}》结构校验未通过：${v.reason}，打回重生`);
    return { type, title, reason: v.reason };
  }
  const row = v.row!;
  log("info", `[${typeName}] 《${title}》结构校验通过 ✓`);

  if (type === "program") {
    const targetLang = (row.language as string) === "python" ? "python" : "cpp";
    log("info", `[编程] 《${title}》沙箱实跑参考代码（${targetLang}）…`);
    // 沙箱实跑参考代码
    const run = await verifyReferenceCode(
      targetLang,
      row.reference_code as string,
      row.test_cases as Array<{ input: string; output: string }>,
      row.time_limit_ms as number,
      row.memory_limit_mb as number,
    );
    if (run.status !== "AC") {
      const reason = `参考代码沙箱验证未通过(${run.status})：第${(run.failedCaseIndex ?? 0) + 1}组 ${
        run.detail ?? ""
      }`;
      log("fail", `[编程] 《${title}》沙箱第${(run.failedCaseIndex ?? 0) + 1}组用例不符（${run.status}），打回重生`);
      return { type, title, reason };
    }
    const totalCases = (row.test_cases as unknown[]).length;
    log("info", `[编程] 《${title}》沙箱实跑 ${totalCases}/${totalCases} 用例通过 ✓`);
    // 难度超纲检测
    const over = checkOverScope(targetLang, row.reference_code as string, opts.difficulty);
    if (over) {
      log("fail", `[编程] 《${title}》难度超纲（${over}），打回重生`);
      return { type, title, reason: `难度超纲：${over}` };
    }
    log("info", `[编程] 《${title}》超纲检测通过 ✓`);
  } else {
    const over = checkOverScope(
      row.language === "python" ? "python" : "cpp",
      row.reference_code as string,
      opts.difficulty,
    );
    if (over) {
      log("fail", `[${typeName}] 《${title}》难度超纲（${over}），打回重生`);
      return { type, title, reason: `难度超纲：${over}` };
    }
  }

  const { id } = await getStore().insertQuestion(
    { ...row, teacher_id: opts.teacherId } as never,
    opts.teacherId,
  );
  log("ok", `[${typeName}] 《${title}》全部校验通过，已入库 ✅`);
  return { id, type, title };
}

/**
 * 生成与入库。type 为单题型或 "all"。
 * 每次失败（LLM 解析失败 / 入库验证不过）都会"打回重生"重新生成整批，最多重试 2 次；
 * 重试后仍失败并入档的原因记录到 failures（每道题保留各自的失败原因）。
 */
export async function generateQuestions(
  opts: GenOptions,
  type: GenType | "all",
): Promise<GenResult> {
  const result: GenResult = { inserted: [], failures: [] };
  const log = (level: GenLog["level"], text: string) => opts.onProgress?.({ level, text });
  const typeName = (t: GenType) => (t === "choice" ? "单选题" : t === "multi" ? "多选题" : t === "judge" ? "判断题" : "编程题");
  const allTypes: GenType[] = type === "all" ? ["choice", "multi", "judge", "program"] : [type];
  const types: GenType[] = allTypes
    .filter((t: GenType) => !opts.batchCounts || (opts.batchCounts[t] ?? 0) > 0);

  for (const t of types) {
    const targetCount = opts.batchCounts?.[t] ?? (t === "choice" ? 15 : t === "multi" ? 10 : t === "judge" ? 10 : 2);
    log("info", `═══ 开始生成${typeName(t)}（目标 ${targetCount} 道） ═══`);
    let items: unknown[] = [];
    const insertedIds = new Set<number>();
    const failureTitles = new Set<string>();
    let attempts = 0;
    // 重试 ≤2 次（共最多 3 轮）
    while (attempts <= 2) {
      attempts++;
      if (attempts > 1) log("info", `[${typeName(t)}] 第 ${attempts} 轮：有题目被打回，重新生成补齐…`);
      // 1) LLM 生成（自带解析，失败抛错）
      try {
        log("info", `[${typeName(t)}] 正在请 AI 出题（第 ${attempts} 轮）…`);
        items = await callType(t, opts, opts.headers);
        log("info", `[${typeName(t)}] AI 返回 ${items.length} 道候选，开始逐题验证…`);
      } catch (e) {
        log("fail", `[${typeName(t)}] AI 调用/解析失败：${(e as Error).message.slice(0, 120)}`);
        // LLM 欠费/未配置等不可恢复错误：立即失败并给出真实原因，不做无谓重试（否则用户空等、感觉"一直验证"）。
        const unrecoverable =
          e instanceof LlmError && (e.kind === "billing" || e.kind === "unavailable");
        if (attempts > 2 || unrecoverable) {
          result.failures.push({
            type: t,
            reason: unrecoverable
              ? `LLM 服务不可用：${(e as Error).message.slice(0, 200)}`
              : `LLM 调用/解析失败(已重试${attempts - 1}次)：${(e as Error).message.slice(0, 200)}`,
          });
          break;
        }
        continue;
      }

      // 2) 逐题验证 + 入库
      let anyFail = false;
      for (const it of items) {
        if (insertedIds.size >= targetCount) break;
        const raw = (it || {}) as Record<string, unknown>;
        const key = str(raw.stem).slice(0, 40) || str(raw.title);
        if (failureTitles.has(key)) continue; // 已重试失败过的，避免重复入库同题
        const qresult = await validateAndInsert(t, raw, opts);
        if (!qresult) continue;
        if (qresult.id && !insertedIds.has(qresult.id)) {
          insertedIds.add(qresult.id);
          const qRow = await getStore().getQuestion(qresult.id);
          result.inserted.push({
            id: qresult.id,
            type: t,
            title: qresult.title || "",
            difficulty: qRow?.difficulty,
            language: qRow?.language,
            exam_ref: qRow?.exam_ref || "",
          });
        } else if (!qresult.id) {
          anyFail = true;
          failureTitles.add(key);
          result.failures.push({
            type: t,
            title: qresult.title,
            reason: qresult.reason || "",
          });
        }
      }

      if (insertedIds.size < targetCount && !anyFail) {
        anyFail = true;
        log("fail", `[${typeName(t)}] 候选数量不足，已入库 ${insertedIds.size}/${targetCount}，尝试补齐`);
      }
      if (!anyFail) {
        log("ok", `═══ ${typeName(t)}完成：累计 ${insertedIds.size}/${targetCount} 道入库 ═══`);
        break; // 本轮全部通过，进入下一题型
      }
      if (attempts > 2) {
        log("fail", `═══ ${typeName(t)}达到重试上限：入库 ${insertedIds.size} 道，${result.failures.filter(f=>f.type===t).length} 道未通过 ═══`);
        break; // 已达重试上限
      }
    }
  }
  log("done", `全部结束：成功入库 ${result.inserted.length} 道题${result.failures.length ? `，${result.failures.length} 道验证未通过` : ""}。`);
  return result;
}