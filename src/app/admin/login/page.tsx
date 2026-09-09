"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandLogoFull, BRAND_NAME } from "@/components/brand";
import { api } from "@/lib/client";

export default function AdminLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function login() {
    if (!username.trim() || !password) {
      setError("请输入用户名和密码");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const d = await api("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ username: username.trim(), password }),
      });
      if (d.ok) {
        localStorage.setItem("oj_admin", d.token);
        router.push("/admin");
      } else {
        setError(d.error || "登录失败，请检查用户名和密码");
      }
    } catch (e: any) {
      setError(e?.message || "登录失败，请稍后再试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-card-background flex flex-col items-center justify-center p-6">
      <Link href="/" className="absolute top-5 left-5 text-sm text-gray-500 hover:text-gray-700">
        ← 返回学生端
      </Link>
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <BrandLogoFull height={64} />
          <h1 className="mt-4 text-2xl font-extrabold text-gray-800">{BRAND_NAME}</h1>
          <p className="text-sm text-gray-500 mt-1">管理员登录 · 教师账号管理平台</p>
        </div>

        <div className="bg-background rounded-card border shadow-sm p-6 space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700">管理员用户名</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              autoComplete="username"
              className="mt-1 w-full rounded-full border bg-white px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#3b82f6]"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              autoComplete="current-password"
              onKeyDown={(e) => e.key === "Enter" && login()}
              className="mt-1 w-full rounded-full border bg-white px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#3b82f6]"
            />
          </div>

          {error && <p className="text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2">{error}</p>}

          <button
            onClick={login}
            disabled={loading}
            className="w-full py-3 rounded-full font-bold text-white bg-[#3b82f6] hover:bg-[#2563eb] transition disabled:opacity-60 disabled:pointer-events-none"
          >
            {loading ? "登录中…" : "登录"}
          </button>

          <p className="text-xs text-gray-400 text-center">
            初始账号：admin / admin123（登录后请尽快修改）
          </p>
        </div>
      </div>
    </div>
  );
}