"use client";

import { useEffect, useState } from "react";
import { loadStudent, type StudentSession } from "@/lib/session";

/**
 * 学生会话 Hook。
 * - 惰性初始化：首次客户端渲染即同步从 localStorage 读身份，首帧就有登录态，
 *   避免「首帧恒为 null」被登录守卫误判重定向（抢跑竞态）。
 * - ready 标志：SSR 与客户端首帧都保持 false，effect 后才置 true，
 *   既避免 Hydration 不一致，也保证只有在「身份已确认」后守卫才决定是否跳转。
 * - 顺带在挂载后重读一次身份，覆盖退出/换号等场景的响应。
 */
export function useStudent(): {
  student: StudentSession | null;
  ready: boolean;
} {
  const [ready, setReady] = useState(false);
  const [s, setS] = useState<StudentSession | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return loadStudent();
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      setS(loadStudent());
    } catch {
      setS(null);
    }
    setReady(true);
  }, []);

  return { student: s, ready };
}