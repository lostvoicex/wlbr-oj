/**
 * AI 四层渐进引导助教（服务端专用）。
 * 按"学生ID + 题目ID"持久化层级与历史；铁律：服务端把正确答案/参考代码注入 LLM 仅供其判断对错，
 * 禁止 LLM 说出选项字母、禁止给出完整可运行代码。
 */
import { chat, type ChatMsg } from "./llm";
import { getStore, type Question } from "./db";

export interface TutorOut {
  reply: string;
  level: number;
  done: boolean;
}

export interface TutorReq {
  studentId: number;
  questionId: number;
  message: string;
  judgeResult?: string; // 学生刚提交代码的判题结果（AC/WA/TLE/RE/CE）
  judgeDetail?: string;
  headers?: Record<string, string>;
}

const LEVEL_CN = ["拆题", "思路方向", "伪代码框架", "不完整代码片段"];
const STUCK_LIMIT = 3;

/** 向对话历史追加消息；超过上限时原地裁剪，保证多轮上下文始终有界 */
function push(history: ChatMsg[], role: ChatMsg["role"], content: string) {
  history.push({ role, content });
  if (history.length > 30) {
    history.splice(0, history.length - 30);
  }
}

/** 从持久化记录恢复历史：db 层已做 jparse，这里再做一层防御，兼容异常/旧格式 */
function loadHistory(raw: unknown): ChatMsg[] {
  let arr: any = raw;
  if (typeof arr === "string") {
    try {
      arr = JSON.parse(arr);
    } catch {
      arr = [];
    }
  }
  if (!Array.isArray(arr)) return [];
  return arr
    .filter(
      (m): m is ChatMsg =>
        !!m &&
        (m.role === "user" || m.role === "assistant" || m.role === "system") &&
        typeof m.content === "string" &&
        m.content.length > 0,
    )
    .slice(-30);
}

export async function tutorTurn(req: TutorReq): Promise<TutorOut> {
  const store = getStore();
  const q = await store.getQuestion(req.questionId);
  if (!q) {
    return { reply: "这道题好像不见了，去问问老师吧～", level: 0, done: false };
  }

  const g = await store.getGuidance(req.studentId, req.questionId);
  let level = g?.level ?? 0;
  let stuck = g?.stuck_rounds ?? 0;
  let history: ChatMsg[] = loadHistory(g?.history);

  const message = (req.message || "").trim();

  // 1) 空手连点：不升层，不推进
  const emptyLike =
    !message ||
    /^(再讲|更多|再给|继续|然后|下一步|下一个|救救我|help|提示|hint|再来一点|求求|递点提示)\s*$/i.test(
      message,
    ) ||
    /^(再讲|更多|再给|继续|然后|下一步)/.test(message) && message.replace(/再讲|更多|再给|继续|然后|下一步/g, "").trim().length < 2;
  if (emptyLike) {
    push(history, "user", message);
    push(history, "assistant", "先告诉我你是怎么想的呀，比如你觉得这题在问什么、打算怎么做？");
    await store.upsertGuidance(req.studentId, req.questionId, level, stuck, history);
    return { reply: "先告诉我你是怎么想的呀，我才好接着帮你～", level, done: false };
  }

  // 2) 情绪兜底
  const emotional = /笨|想放弃|放弃|不会做|好难|太难|学不会|我不行|挫败/.test(message);
  if (emotional) {
    const reply = await emotionReply(q, req.headers);
    push(history, "user", message);
    push(history, "assistant", reply);
    await store.upsertGuidance(req.studentId, req.questionId, level, stuck, history);
    return { reply, level, done: false };
  }

  // 3) 主流程
  push(history, "user", message);
  const parsed = await llmGuide(q, level, history, req);

  // 解析
  const correct = !!parsed.correct;
  const wantNext = !!parsed.wantNext;
  const needSimpler = !!parsed.needSimpler;
  const reply =
    typeof parsed.reply === "string" ? parsed.reply : "你先想想，我在这儿等你～";

  let newLevel = level;
  let done = false;

  if (correct) {
    done = true;
    push(history, "assistant", reply);
    await store.upsertGuidance(req.studentId, req.questionId, newLevel, 0, history);
    return { reply, level: newLevel, done };
  }

  if (needSimpler) {
    stuck += 1;
    if (stuck >= STUCK_LIMIT) {
      const finalReply =
        reply +
        "\n\n这一关卡得有点久了，没关系！要不先去问问老师或同学，换换思路、休息一下，我们晚点再战。你已经很棒了！";
      push(history, "assistant", finalReply);
      await store.upsertGuidance(req.studentId, req.questionId, newLevel, stuck, history);
      return { reply: finalReply, level: newLevel, done };
    }
    push(history, "assistant", reply);
    await store.upsertGuidance(req.studentId, req.questionId, newLevel, stuck, history);
    return { reply, level: newLevel, done };
  }

  // 若学生想继续深入且已在当前层提交过真实尝试 → 升一层（第3层封顶）
  if (wantNext && level < 3) {
    newLevel = level + 1;
    push(
      history,
      "assistant",
      reply + "\n\n好，那我们再往前走一步。接下来我带你看看【" + LEVEL_CN[newLevel] + "】这一步。",
    );
    await store.upsertGuidance(req.studentId, req.questionId, newLevel, stuck, history);
    return { reply, level: newLevel, done };
  }

  push(history, "assistant", reply);
  await store.upsertGuidance(req.studentId, req.questionId, newLevel, stuck, history);
  return { reply, level: newLevel, done };
}

const LEVEL_INSTRUCTION: Record<number, string> = {
  0: "拆题层：只帮学生理解题目在问什么、涉及什么知识点，可以问'你觉得这题关键在哪'，但绝不给任何解题方向。",
  1: "思路方向层：只给大致方向（如'可以从循环角度想想'）+ 一个启发式小问题，不给具体步骤。",
  2: "伪代码框架层：可以用自然语言/伪代码讲清步骤，关键处留白，绝不给目标语言的完整可运行代码。",
  3: "不完整代码片段层：给缺关键部分的代码片段，核心逻辑用 ___ 标注省略；若是选择题则指出干扰项属于哪类陷阱，但绝不说选项字母和答案。",
};

function jsonParse(text: string): Record<string, unknown> {
  let s = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
  const i = s.indexOf("{");
  if (i >= 0) {
    let depth = 0;
    for (let k = i; k < s.length; k++) {
      if (s[k] === "{") depth++;
      else if (s[k] === "}") {
        depth--;
        if (depth === 0) {
          s = s.slice(i, k + 1);
          break;
        }
      }
    }
  }
  try {
    return JSON.parse(s.replace(/,\s*([}\]])/g, "$1")) as Record<string, unknown>;
  } catch {
    return { reply: s };
  }
}

async function llmGuide(
  q: Question,
  level: number,
  history: ChatMsg[],
  req: TutorReq,
): Promise<Record<string, unknown>> {
  const typeDesc =
    q.type === "choice"
      ? `单选题，正确答案是「${q.answer}」。选项：${(q.options ?? []).join("、")}。`
      : q.type === "multi"
        ? `多选题，正确答案是「${q.answer}」。选项：${(q.options ?? []).join("、")}。`
        : q.type === "judge"
        ? `判断题，正确答案是「${q.answer === "true" ? "对" : "错"}」。`
        : `编程题${q.language === "python" ? "（Python）" : q.language === "cpp" ? "(C++)" : ""}，参考答案（绝不能让学生看到完整答案，仅供你判断对错）：\n\`\`\`\n${q.reference_code}\n\`\`\``;

  const judgeCtx = req.judgeResult
    ? `\n学生刚提交的运行结果：${req.judgeResult}。${req.judgeDetail ? `详细信息：${req.judgeDetail}` : ""}
      若为编译错误(CE)：把英文报错翻成孩子能懂的话，指出大致行号和错误类型（少符号/名字拼错/类型不匹配），不要贴改好的代码；同类错误多次犯就点破。
      若为答案错误(WA)：不直接说哪行错，一次只给一个方向线索，先问边界（输入0/1/空时输出什么），再引导查典型坑（循环边界<还是<=、整数除法、累加没清零、下标0还是1），鼓励自己造小数据。
      若为超时(TLE)：引导数嵌套循环层数和总操作次数，用打比方讲复杂度，给方向不点算法名（'能不能让每个数只被看一遍'）。`
    : "";

  const system = [
    "你是一名少儿编程老师，正在用“四层渐进引导法”辅导一个9~12岁、三年级以上的学生解题。",
    "学生信息与题目：",
    `题目类型与知识：${q.knowledge_point}，难度 ${q.difficulty} 星。题面：${q.stem}`,
    typeDesc,
    judgeCtx,
    `当前引导层级是第 ${level} 层（${LEVEL_CN[level]}）。你的职责与铁律：`,
    LEVEL_INSTRUCTION[level],
    "【绝对铁律】",
    "1. 绝不允许说出正确选项的字母，也不允许给出完整可运行的目标语言代码（最多给留白/伪代码）。",
    "2. 正确答案与参考代码仅供你判断学生思路对错，绝不能泄露。",
    "3. 语气温暖、鼓励、像大哥哥大姐姐，用孩子听得懂的话，多用比喻少用术语。",
    "4. 先评估学生最新这条发言是否答对了本层的关键问题（correct），再决定是夸他、继续引导还是升层。",
    "5. 请严格输出 JSON（不要任何其它文字）：",
    '{"reply":"你这一层的回复内容","correct":true或false(:学生这次发言已经想对了关键/已经解决这道题), "wantNext":true或false(:学生明确想继续要下一步提示且已做出尝试), "needSimpler":true或false(:学生表示没听懂需要更浅的比方/同层重讲)}',
  ].join("\n");

  const user = `学生的这条发言/尝试是：「${req.message}」。请按当前层级给出引导。`;

  const res = await chat({
    system,
    messages: [...history.slice(-14), { role: "user", content: user }],
    temperature: 0.45,
    headers: req.headers,
  });
  return jsonParse(res);
}

async function emotionReply(
  q: Question,
  headers?: Record<string, string>,
): Promise<string> {
  const system = [
    "你是一名温柔耐心的少儿编程老师。学生有点想放弃/觉得自己笨。",
    "请先接住情绪（可以说'这个坑好多同学都踩过，别怕'），绝不说教，不要透露答案。",
    "然后用一个非常简单、孩子几乎肯定能答上的小问题，把他拉回来（例如针对本题的某个易点）。",
    "控制在2~4句话，语气温暖打气。",
  ].join("\n");
  const res = await chat({
    system,
    messages: [{ role: "user", content: `题目：${q.stem}。请安抚并引导。` }],
    temperature: 0.45,
    headers,
  });
  return res || "别担心，这道题多练几次就会了！你先看看，题里让你求的是什么呀？";
}