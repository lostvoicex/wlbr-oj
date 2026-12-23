/**
 * LLM 统一封装（服务端专用，key 永不进前端）。
 * 通过环境变量 LLM_BASE_URL / LLM_API_KEY / LLM_MODEL 走 OpenAI 兼容接口
 * （DeepSeek / 通义 / Kimi / OpenAI / 任何兼容网关均可），完全不依赖特定平台。
 * 未配置时 chat() 抛出 kind="unavailable" 的 LlmError，由路由层返回友好提示。
 *
 * 错误模型：任何上游失败都会被归一化为 LlmError，带 kind：
 *  - "billing"  欠费/余额不足/402
 *  - "unavailable" 未配置或服务不可用
 *  - "other"    其它错误（限流、网络、解析等）
 * 路由层据此返回结构化友好错误，而不是裸 500。
 */

export interface ChatMsg {
  role: "system" | "user" | "assistant";
  content: string;
}

export type LlmErrorKind = "billing" | "unavailable" | "other";

export class LlmError extends Error {
  kind: LlmErrorKind;
  status?: number;
  constructor(kind: LlmErrorKind, message: string, status?: number) {
    super(message);
    this.name = "LlmError";
    this.kind = kind;
    this.status = status;
  }
}

export function currentModel(): string {
  return process.env.LLM_MODEL || "deepseek-chat";
}

/** 是否已配置 OpenAI 兼容环境变量。 */
export function isLLMConfigured(): boolean {
  return !!(process.env.LLM_BASE_URL && process.env.LLM_API_KEY);
}

/** 运行模式：统一为 OpenAI 兼容接口。 */
export function llmMode(): "openai-compat" {
  return "openai-compat";
}

function chatEndpoint(base: string): string {
  const b = base.replace(/\/+$/, "");
  if (b.endsWith("/chat/completions")) return b;
  if (b.endsWith("/v1")) return b + "/chat/completions";
  return b + "/v1/chat/completions";
}

/** 从 HTTP 状态码 + 错误文本推断错误类别 */
function classifyHttpError(status: number, text: string): LlmErrorKind {
  const t = (text || "").toLowerCase();
  if (
    status === 402 ||
    status === 403 && /billing|quota|balance|insufficient|credit|欠费|余额|额度/.test(t) ||
    /insufficient|quota|billing|balance|credit|欠费|余额不足|额度已用尽|payment/.test(t)
  ) {
    return "billing";
  }
  if (status === 401 || status === 404) return "unavailable";
  return "other";
}

/** 从抛出的异常文本推断错误类别 */
function classifyException(e: unknown): LlmErrorKind {
  const t = String((e as Error)?.message || e || "").toLowerCase();
  if (
    /402|billing|quota|insufficient|balance|credit|payment|欠费|余额|额度/.test(t)
  ) {
    return "billing";
  }
  if (/401|unauthorized|api key|not configured|未配置|unavailable/.test(t)) {
    return "unavailable";
  }
  return "other";
}

interface ChatOptions {
  system?: string;
  messages: ChatMsg[];
  temperature?: number;
  headers?: Record<string, string>;
  json?: boolean;
  maxTokens?: number;
  /** 单次请求超时（毫秒）。默认 120s；可用环境变量 LLM_TIMEOUT_MS 覆盖。 */
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS) > 0
  ? Number(process.env.LLM_TIMEOUT_MS)
  : 120_000;

export async function chat(opts: ChatOptions): Promise<string> {
  const { system, messages, temperature = 0.7, headers, maxTokens, timeoutMs } = opts;
  const baseURL = process.env.LLM_BASE_URL;
  const apiKey = process.env.LLM_API_KEY;

  if (!baseURL || !apiKey) {
    throw new LlmError(
      "unavailable",
      "未配置 LLM：请设置环境变量 LLM_BASE_URL / LLM_API_KEY / LLM_MODEL（OpenAI 兼容接口）",
    );
  }

  const msgs: ChatMsg[] = [];
  if (system) msgs.push({ role: "system", content: system });
  msgs.push(...messages);
  const body: Record<string, unknown> = {
    model: currentModel(),
    messages: msgs,
    temperature,
    // 明确非流式：本封装用 res.json() 解析，避免某些网关默认 stream=true 返回 SSE 导致解析失败。
    stream: false,
  };
  if (maxTokens) body.max_tokens = maxTokens;
  const budget = timeoutMs && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS;
  let res: Response;
  try {
    res = await fetch(chatEndpoint(baseURL), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...(headers || {}),
      },
      body: JSON.stringify(body),
      // 关键：必须有超时，否则上游 hang 会让出题 job 永远卡在 running（前端永远转圈）。
      signal: AbortSignal.timeout(budget),
    });
  } catch (e) {
    const err = e as Error;
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      throw new LlmError(
        "other",
        `LLM 响应超时（>${Math.round(budget / 1000)} 秒未返回）。可能是单次出题量过大或上游繁忙，请减少题量或稍后重试。`,
      );
    }
    throw new LlmError("other", `LLM 网络请求失败：${err.message}`);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const kind = classifyHttpError(res.status, text);
    throw new LlmError(
      kind,
      `LLM HTTP ${res.status}: ${text.slice(0, 500)}`,
      res.status,
    );
  }
  // 上游可能强制返回 SSE（忽略 stream:false，如部分聚合网关）。此时按 SSE 解析，累加正文增量（忽略思考链）。
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("text/event-stream")) {
    const raw = await res.text();
    let content = "";
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const j = JSON.parse(payload) as {
          error?: { code?: string; message?: string };
          choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
        };
        // 上游业务错误（欠费/模型不存在/限流等）必须以真实原因抛出，不能吞成"无正文"。
        if (j.error) {
          const em = j.error.message || JSON.stringify(j.error);
          const sig = `${j.error.code || ""} ${em}`;
          const kind = /balance|overdue|quota|billing|欠费|资源点|积分|insufficient/i.test(sig)
            ? "billing"
            : "other";
          throw new LlmError(kind, `上游 LLM 返回错误：${em.slice(0, 300)}`);
        }
        const piece = j.choices?.[0]?.delta?.content ?? j.choices?.[0]?.message?.content;
        if (typeof piece === "string") content += piece;
      } catch (e) {
        if (e instanceof LlmError) throw e;
        // 否则跳过 keep-alive 注释行或非 JSON 片段
      }
    }
    if (!content.trim()) {
      throw new LlmError("other", "上游 SSE 响应中未解析到有效正文内容");
    }
    return content;
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? "";
}

export interface LlmProbeResult {
  ok: boolean;
  kind: LlmErrorKind;
  mode: "openai-compat";
  model: string;
  message?: string;
}

/**
 * 轻量真实探测：发一条极短请求判断 LLM 是否可用 / 是否欠费。
 * 供老师端状态接口在出题前预警，避免点了才发现。
 */
export async function probeLLM(headers?: Record<string, string>): Promise<LlmProbeResult> {
  const mode = llmMode();
  try {
    await chat({
      messages: [{ role: "user", content: "ping" }],
      temperature: 0,
      maxTokens: 1,
      headers,
      timeoutMs: 20_000,
    });
    return { ok: true, kind: "other", mode, model: currentModel() };
  } catch (e) {
    const err = e instanceof LlmError ? e : new LlmError(classifyException(e), String((e as Error)?.message || e));
    return {
      ok: false,
      kind: err.kind,
      mode,
      model: currentModel(),
      message: err.message,
    };
  }
}
