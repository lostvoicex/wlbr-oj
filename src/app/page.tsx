"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { saveStudent, loadStudent } from "@/lib/session";
import { api } from "@/lib/client";
import { FetchError } from "@/components/error-boundary";
import { BrandLogo, BRAND_NAME } from "@/components/brand";

interface ClassInfo {
  id: number;
  name: string;
  students: { id: number; name: string }[];
}

export default function LoginPage() {
  const router = useRouter();
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [classId, setClassId] = useState<number | null>(null);
  const [studentId, setStudentId] = useState<number | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [classError, setClassError] = useState("");
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (loadStudent()) {
      router.replace("/student");
      return;
    }
    let cancelled = false;
    (async () => {
      setClassError("");
      try {
        const d = await api<{ classes: ClassInfo[] }>("/api/classes");
        if (cancelled) return;
        setClasses(d.classes || []);
        if (d.classes?.length) setClassId(d.classes[0].id);
      } catch (e: any) {
        if (!cancelled) setClassError(e?.message || "加载失败，请重试");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router, retryTick]);

  const cur = classes.find((c) => c.id === classId) || null;

  async function login() {
    setError("");
    if (studentId === null) {
      setError("先选一个名字吧～");
      return;
    }
    setLoading(true);
    try {
      const d = await api<{
        ok: boolean;
        error?: string;
        student?: any;
      }>("/api/auth/student-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, password }),
      });
      if (d.ok) {
        saveStudent({
          id: d.student.id,
          name: d.student.name,
          classId: d.student.classId,
          className: d.student.className,
        });
        router.replace("/student");
      } else {
        setError(d.error || "登录失败");
      }
    } catch (e: any) {
      setError(e?.message || "网络开小差啦，再试一次");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page-bg flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="mb-8 text-center">
        {/* Logo 位（占位）：明天替换为真实 logo 图片 */}
        <div className="mb-3 flex justify-center">
          <BrandLogo size={72} variant="light" />
        </div>
        <h1 className="text-3xl font-black text-white drop-shadow md:text-4xl">
          {BRAND_NAME}
        </h1>
        <p className="mt-2 text-white/90">选上你的名字，一起闯关刷题吧！</p>
      </div>

      <div className="w-full max-w-2xl rounded-3xl bg-white/95 p-6 shadow-xl backdrop-blur md:p-8">
        <label className="mb-2 block text-sm font-bold text-slate-600">
          ① 选择你的班级
        </label>
        <div className="mb-5 flex flex-wrap gap-2">
          {classes.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setClassId(c.id);
                setStudentId(null);
              }}
              className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
                classId === c.id
                  ? "bg-indigo-500 text-white shadow"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {c.name}
            </button>
          ))}
          {classError ? (
            <FetchError message={classError} onRetry={() => setRetryTick((t) => t + 1)} />
          ) : classes.length === 0 && !loading ? (
            <p className="text-sm text-slate-400">
              还没有班级，请联系老师添加～
            </p>
          ) : null}
        </div>

        <label className="mb-2 block text-sm font-bold text-slate-600">
          ② 点一下，找到你的名字
        </label>
        <div className="mb-5 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {cur?.students.map((s) => (
            <button
              key={s.id}
              onClick={() => setStudentId(s.id)}
              className={`rounded-xl px-2 py-2.5 text-sm font-bold transition ${
                studentId === s.id
                  ? "bg-amber-400 text-white shadow ring-2 ring-amber-200"
                  : "bg-slate-50 text-slate-700 hover:bg-amber-50"
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>

        <label className="mb-2 block text-sm font-bold text-slate-600">
          ③ 输入你的密码
        </label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && login()}
          placeholder="请输入密码（老师会告诉你）"
          className="mb-2 w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-base outline-none focus:border-indigo-400"
        />

        {error && (
          <p className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600">
            {error}
          </p>
        )}

        <button
          onClick={login}
          disabled={loading || studentId === null}
          className="mt-2 w-full rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-500 py-3.5 text-lg font-black text-white shadow-lg transition hover:opacity-90 disabled:opacity-40"
        >
          {loading ? "登录中…" : "进入闯关 🎮"}
        </button>

        <button
          onClick={() => router.push("/teacher/login")}
          className="mt-4 w-full text-center text-sm text-slate-400 hover:text-slate-600"
        >
          我是老师，进入管理后台
        </button>
      </div>
    </main>
  );
}