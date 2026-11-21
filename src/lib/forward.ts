/**
 * 历史遗留：原用于向平台 SDK 转发鉴权/追踪上下文头。
 * 外部化之后，LLM 统一走标准 OpenAI 兼容接口（见 src/lib/llm.ts），
 * 不再需要向任何平台转发请求头，因此返回空对象。
 * 保留函数签名以兼容既有调用方（generate / tutor / llm-status / probe 等）。
 */
export function getForwardHeaders(_headers: Headers): Record<string, string> {
  return {};
}
