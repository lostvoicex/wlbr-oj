"use client";

/**
 * 统一 API 请求封装：try/catch 兜底、检查 r.ok 与 content-type、
 * 非 JSON 响应不直接 .json()，并对网络 / 服务端错误输出少儿化友好文案。
 */
import { studentToken } from "./session";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function friendly(status: number): string {
  if (status === 0) return "网络开小差啦，检查一下再试试";
  if (status >= 500) return "服务器开小差了，过一会儿再试试";
  if (status === 404) return "你要找的东西没找到呀";
  if (status === 401 || status === 403) return "这个操作没有权限哦";
  return "出了点小状况，点我重试";
}

export async function api<T = any>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  // 自动携带学生 HMAC token（学生接口防越权）；教师/管理请求已带各自 token，不覆盖
  const headers = new Headers(options?.headers);
  const st = studentToken();
  if (
    st &&
    !headers.has("x-student-token") &&
    !headers.has("x-teacher-token") &&
    !headers.has("x-admin-token")
  ) {
    headers.set("x-student-token", st);
  }
  const opts: RequestInit = { ...options, headers };

  let res: Response;
  try {
    res = await fetch(url, opts);
  } catch {
    throw new ApiError(friendly(0), 0);
  }

  const ct = res.headers.get("content-type") || "";
  let body: unknown = null;
  if (ct.includes("application/json")) {
    try {
      body = await res.json();
    } catch {
      body = null;
    }
  } else {
    try {
      body = await res.text();
    } catch {
      body = null;
    }
  }

  if (!res.ok) {
    const msg =
      body && typeof body === "object" && (body as any).error
        ? String((body as any).error)
        : friendly(res.status);
    throw new ApiError(msg || friendly(res.status), res.status);
  }

  return body as T;
}