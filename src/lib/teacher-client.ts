"use client";

import { api } from "@/lib/client";

export function teacherToken(): string {
  try {
    return JSON.parse(localStorage.getItem("oj_teacher") || "{}").token || "";
  } catch {
    return "";
  }
}

export async function teacherApi<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("x-teacher-token", teacherToken());
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return api<T>(url, { ...options, headers });
}
