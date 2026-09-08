"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { BrandLogo, BRAND_NAME } from "@/components/brand";

export default function TeacherLogin() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function login() {
    setError("");
    setLoading(true);
    try {
      const r = await api<{ ok: boolean; token?: string }>("/api/teacher/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (r.ok && r.token) {
        localStorage.setItem("oj_teacher", JSON.stringify({ token: r.token }));
        router.replace("/teacher");
      } else {
        setError("密码不对哦，请再试一次");
      }
    } catch (e: any) {
      setError(e?.message || "网络开小差啦，再试一次");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-8 shadow-lg">
        <div className="mb-3 flex justify-center">
          {/* Logo 位（占位）：明天替换为真实 logo 图片 */}
          <BrandLogo size={64} variant="white" />
        </div>
        <h1 className="mb-1 text-center text-xl font-black text-slate-800">
          {BRAND_NAME} · 老师管理后台
        </h1>
        <p className="mb-1 text-center text-sm text-slate-400">
          请输入管理密码
        </p>
        <p className="mb-6 text-center text-xs text-amber-500">
          初始密码：oj2026（登录后请修改）
        </p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && login()}
          placeholder="管理密码"
          className="mb-4 w-full rounded-xl border-2 border-slate-200 px-4 py-3 outline-none focus:border-indigo-400"
        />
        {error && (
          <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600">
            {error}
          </p>
        )}
        <button
          onClick={login}
          disabled={loading}
          className="w-full rounded-2xl bg-indigo-500 py-3 font-black text-white shadow-lg hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "验证中…" : "登录"}
        </button>
        <button
          onClick={() => router.push("/")}
          className="mt-4 w-full text-center text-sm text-slate-400 hover:text-slate-600"
        >
          ← 返回学生入口
        </button>
      </div>
    </main>
  );
}