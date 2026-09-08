/**
 * LLM 统一封装（服务端专用，key 永不进前端）。
 * 优先读取环境变量 LLM_BASE_URL / LLM_API_KEY / LLM_MODEL 走 OpenAI 兼容接口；
 * 若未显式配置则回退到平台 SDK（coze-coding-dev-sdk，需转发请求头鉴权）。
 *
 * 错误模型：任何上游失败都会被归一化为 LlmError，带 kind：
 *  - "billing"  欠费/余额不足/402
 *  - "unavailable" 未配置或服务不可用
 *  - "other"    其它错误（限流、网络、解析等）
 * 路由层据此返回结构化友好错误，而不是裸 500。
 */
import { LLMClient, Config } from "coze-coding-dev-sdk";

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
  return process.env.LLM_MODEL || "doubao-seed-2-0-pro-260215";
}

/** 是否显式配置了 OpenAI 兼容环境变量（否则走平台 SDK）。 */
export function llmMode(): "openai-compat" | "platform-sdk" {
  return process.env.LLM_BASE_URL && process.env.LLM_API_KEY
    ? "openai-compat"
    : "platform-sdk";
}

function chatEndpoint(base: string): string {
  let b = base.replace(/\/+$/, "");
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

/** 从抛出的异常文本推断错误类别（SDK 路径） */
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
}

export async function chat(opts: ChatOptions): Promise<string> {
  const { system, messages, temperature = 0.7, headers, maxTokens } = opts;
  const baseURL = process.env.LLM_BASE_URL;
  const apiKey = process.env.LLM_API_KEY;

  if (baseURL && apiKey) {
    const msgs: ChatMsg[] = [];
    if (system) msgs.push({ role: "system", content: system });
    msgs.push(...messages);
    const body: Record<string, unknown> = {
      model: currentModel(),
      messages: msgs,
      temperature,
    };
    if (maxTokens) body.max_tokens = maxTokens;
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
      });
    } catch (e) {
      throw new LlmError("other", `LLM 网络请求失败：${(e as Error).message}`);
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
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content ?? "";
  }

  // 平台 SDK 回退
  const cfg = new Config();
  const client = new LLMClient(cfg, headers || {});
  const msgs: ChatMsg[] = [];
  if (system) msgs.push({ role: "system", content: system });
  msgs.push(...messages);
  let text = "";
  try {
    const stream = await client.stream(msgs as never, {
      model: currentModel(),
      temperature,
    });
    for await (const chunk of stream) {
      if (chunk?.content) text += chunk.content;
    }
  } catch (e) {
    // stream 失败再试一次非流式；仍失败则归类抛出
    try {
      const resp = await client.invoke(msgs as never, {
        model: currentModel(),
        temperature,
        streaming: false,
      });
      text = resp?.content ?? "";
    } catch (e2) {
      const kind = classifyException(e2) === "other" ? classifyException(e) : classifyException(e2);
      throw new LlmError(kind, `LLM 调用失败：${(e2 as Error)?.message || (e as Error)?.message}`);
    }
  }
  if (!text) {
    // 空响应可能是被限流/拒答，按 other 处理
    throw new LlmError("other", "LLM 返回为空");
  }
  return text;
}

export interface LlmProbeResult {
  ok: boolean;
  kind: LlmErrorKind;
  mode: "openai-compat" | "platform-sdk";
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
    const out = await chat({
      messages: [{ role: "user", content: "ping" }],
      temperature: 0,
      maxTokens: 1,
      headers,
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
