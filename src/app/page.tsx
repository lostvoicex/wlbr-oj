"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { saveStudent, loadStudent } from "@/lib/session";
import { api } from "@/lib/client";
import { FetchError } from "@/components/error-boundary";
import { BrandLogoFull, BRAND_NAME } from "@/components/brand";

interface Row {
  id: number;
  name: string;
}

export default function LoginPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"code" | "pick">("code");
  const [classInfo, setClassInfo] = useState<{ id: number; name: string } | null>(null);
  const [students, setStudents] = useState<Row[]>([]);
  const [studentId, setStudentId] = useState<number | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [lookupErr, setLookupErr] = useState("");
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (loadStudent()) {
      router.replace("/student");
    }
  }, [router]);

  async function lookupClass() {
    setError("");
    setLookupErr("");
    const c = code.trim();
    if (!/^\d{6}$/.test(c)) {
      setError("请输入 6 位数字班级码");
      return;
    }
    setLoading(true);
    try {
      const d = await api<{
        ok: boolean;
        error?: string;
        class?: { id: number; name: string };
        students?: Row[];
      }>(`/api/classes?code=${encodeURIComponent(c)}`);
      if (d.ok && d.class) {
        setClassInfo(d.class);
        setStudents(d.students || []);
        setStudentId(null);
        setStep("pick");
      } else {
        setLookupErr(d.error || "没有找到这个班级码");
      }
    } catch (e: any) {
      setLookupErr(e?.message || "网络开小差啦，再试一次");
    } finally {
      setLoading(false);
    }
  }

  async function login() {
    setError("");
    if (studentId === null || !classInfo) {
      setError("先选一个名字吧～");
      return;
    }
    setLoading(true);
    try {
      const d = await api<{ ok: boolean; error?: string; token?: string; student?: any }>(
        "/api/auth/student-login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ classId: classInfo.id, studentId, password }),
        }
      );
      if (d.ok) {
        saveStudent({
          id: d.student.id,
          name: d.student.name,
          classId: d.student.classId,
          className: d.student.className,
          token: d.token,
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
        <div className="mb-3 flex justify-center">
          <BrandLogoFull height={72} />
        </div>
        <h1 className="text-3xl font-black text-slate-800 md:text-4xl">
          {BRAND_NAME}
        </h1>
        <p className="mt-2 text-slate-500">输入班级码，找到你的名字一起闯关刷题吧！</p>
      </div>

      <div className="w-full max-w-2xl rounded-3xl bg-white/95 p-6 shadow-xl backdrop-blur md:p-8">
        {step === "code" ? (
          <>
            <label className="mb-2 block text-sm font-bold text-slate-600">
              ① 输入老师给的 6 位班级码
            </label>
            <input
              autoFocus
              value={code}
              onChange={(e) =>
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              onKeyDown={(e) => e.key === "Enter" && lookupClass()}
              placeholder="例如 481209"
              inputMode="numeric"
              className="mb-2 w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-center text-2xl font-black tracking-[0.4em] text-slate-700 outline-none focus:border-indigo-400"
            />

            {lookupErr && (
              <p className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600">
                {lookupErr}
              </p>
            )}
            {error && (
              <p className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600">
                {error}
              </p>
            )}

            <button
              onClick={lookupClass}
              disabled={loading}
              className="mt-2 w-full rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-500 py-3.5 text-lg font-black text-white shadow-lg transition hover:opacity-90 disabled:opacity-40"
            >
              {loading ? "查找中…" : "下一步 🔍"}
            </button>
            <p className="mt-3 text-center text-xs text-slate-400">
              班级码问你的老师要哦
            </p>
          </>
        ) : (
          <>
            <button
              onClick={() => setStep("code")}
              className="mb-3 text-sm font-bold text-indigo-500 hover:text-indigo-600"
            >
              ← 换一个班级码
            </button>
            <p className="mb-3 rounded-xl bg-indigo-50 px-3 py-2 text-sm font-bold text-indigo-600">
              {classInfo?.name}
            </p>

            <label className="mb-2 block text-sm font-bold text-slate-600">
              ② 点一下，找到你的名字
            </label>
            <div className="mb-5 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {students.map((s) => (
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
              {students.length === 0 && (
                <p className="col-span-full text-sm text-slate-400">
                  这个班级还没有学生，请联系老师添加～
                </p>
              )}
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
          </>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-center gap-4 border-t border-slate-100 pt-4">
          <button
            onClick={() => router.push("/parent")}
            className="text-sm font-bold text-sky-500 hover:text-sky-600"
          >
            家长查看学习报告
          </button>
          <span className="text-slate-300">·</span>
          <button
            onClick={() => router.push("/teacher/login")}
            className="text-sm text-slate-400 hover:text-slate-600"
          >
            我是老师
          </button>
          <span className="text-slate-300">·</span>
          <button
            onClick={() => router.push("/admin/login")}
            className="text-sm text-slate-400 hover:text-slate-600"
          >
            我是管理员
          </button>
        </div>
      </div>
    </main>
  );
}