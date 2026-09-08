"use client";

import { useEffect, useState } from "react";
import { loadStudent, type StudentSession } from "@/lib/session";

/**
 * 安全读取学生会话：仅在客户端挂载后返回 localStorage 中的值，
 * 避免在 SSR 首屏渲染时访问 localStorage 导致崩溃或 Hydration 不一致。
 */
export function useStudent(): StudentSession | null {
  const [s, setS] = useState<StudentSession | null>(null);
  useEffect(() => {
    if (typeof window !== "undefined") setS(loadStudent());
  }, []);
  return s;
}