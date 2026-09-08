/**
 * LLM 统一封装（服务端专用，key 永不进前端）。
 * 优先读取环境变量 LLM_BASE_URL / LLM_API_KEY / LLM_MODEL 走 OpenAI 兼容接口；
 * 若未显式配置则回退到平台 SDK（coze-coding-dev-sdk，需转发请求头鉴权）。
 */
import { LLMClient, Config } from "coze-coding-dev-sdk";

export interface ChatMsg {
  role: "system" | "user" | "assistant";
  content: string;
}

export function currentModel(): string {
  return process.env.LLM_MODEL || "doubao-seed-2-0-pro-260215";
}

/** 是否可调用 AI：显式配置了 OpenAI 兼容环境变量，或平台 SDK 可用。 */
export function isLLMConfigured(): boolean {
  if (process.env.LLM_API_KEY || process.env.LLM_BASE_URL) return true;
  // 平台 SDK 依赖请求转发头而非环境 key，视为可用。
  return true;
}

function chatEndpoint(base: string): string {
  let b = base.replace(/\/+$/, "");
  if (b.endsWith("/chat/completions")) return b;
  if (b.endsWith("/v1")) return b + "/chat/completions";
  return b + "/v1/chat/completions";
}

interface ChatOptions {
  system?: string;
  messages: ChatMsg[];
  temperature?: number;
  headers?: Record<string, string>;
  /** 兼容一些网关不允许 response_format 的情况 */
  json?: boolean;
}

export async function chat(opts: ChatOptions): Promise<string> {
  const { system, messages, temperature = 0.7, headers } = opts;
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
    const res = await fetch(chatEndpoint(baseURL), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...(headers || {}),
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`LLM HTTP ${res.status}: ${text.slice(0, 500)}`);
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
  } catch {
    const resp = await client.invoke(msgs as never, {
      model: currentModel(),
      temperature,
      streaming: false,
    });
    text = resp?.content ?? "";
  }
  return text;
}