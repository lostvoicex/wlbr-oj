import { HeaderUtils } from "coze-coding-dev-sdk";

/**
 * 从 Next.js 请求中提取需转发给平台 SDK 的上下文头（鉴权/追踪）。
 */
export function getForwardHeaders(headers: Headers): Record<string, string> {
  try {
    return HeaderUtils.extractForwardHeaders(headers as never) || {};
  } catch {
    return {};
  }
}