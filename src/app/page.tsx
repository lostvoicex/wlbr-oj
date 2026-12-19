"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { saveStudent, loadStudent } from "@/lib/session";
import { api } from "@/lib/client";
import { BrandLogoFull, BRAND_NAME } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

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
  const [lookupErr, setLookupErr] = useState("");
  const [loading, setLoading] = useState(false);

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

  async function handleLogin() {
    setError("");
    if (studentId === null || !classInfo) {
      setError("先选一个名字吧～");
      return;
    }
    setLoading(true);
    try {
      const d = await api<{
        ok: boolean;
        error?: string;
        token?: string;
        student?: any;
      }>(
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 sm:px-6 lg:px-8">
      <BrandLogoFull height={48} className="mb-8" />
      <Card className="w-full max-w-md rounded-2xl shadow-lg border border-border/50">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold text-foreground">
            欢迎来到 {BRAND_NAME}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            输入班级码，找到你的名字一起闯关刷题吧！
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {step === "code" ? (
            <div className="space-y-3">
              <Label htmlFor="class-code" className="text-sm font-medium text-foreground">
                ① 输入老师给的 6 位班级码
              </Label>
              <Input
                id="class-code"
                type="tel"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                onKeyDown={(e) => e.key === "Enter" && lookupClass()}
                placeholder="例如 481209"
                className="text-center text-xl font-black tracking-[0.4em]"
              />
              {lookupErr && (
                <p className="text-sm text-destructive">{lookupErr}</p>
              )}
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button
                onClick={lookupClass}
                disabled={loading}
                className="w-full py-3 text-lg font-semibold rounded-xl"
              >
                {loading ? "查找中…" : "下一步 🔍"}
              </Button>
              <p className="text-xs text-muted-foreground text-center">
                班级码问你的老师要哦
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <Button
                variant="outline"
                onClick={() => setStep("code")}
                className="w-full text-sm text-indigo-600 hover:text-indigo-700"
              >
                ← 换一个班级码
              </Button>
              <div>
                <p className="text-sm font-medium text-foreground">
                  {classInfo?.name}
                </p>
                <Label className="text-sm font-medium text-foreground mb-2 block">
                  ② 点一下，找到你的名字
                </Label>
                <div className="grid grid-cols-3 gap-2">
                  {students.map((s) => (
                    <Button
                      key={s.id}
                      variant={studentId === s.id ? "default" : "outline"}
                      onClick={() => setStudentId(s.id)}
                      className={`rounded-xl px-3 py-2.5 text-sm font-bold transition ${
                        studentId === s.id
                          ? "bg-amber-400 text-white shadow ring-2 ring-amber-200"
                          : "bg-muted text-foreground hover:bg-muted/80"
                      }`}
                    >
                      {s.name}
                    </Button>
                  ))}
                  {students.length === 0 && (
                    <p className="col-span-3 text-sm text-muted-foreground text-center">
                      这个班级还没有学生，请联系老师添加～
                    </p>
                  )}
                </div>
              </div>
              <Label htmlFor="password" className="text-sm font-medium text-foreground">
                ③ 输入你的密码
              </Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                placeholder="请输入密码（老师会告诉你）"
                className="text-base"
              />
              <p className="text-xs text-muted-foreground">
                新同学默认密码一般是 <span className="font-mono font-semibold text-foreground">123456</span>，老师也可能单独告诉你哦
              </p>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button
                onClick={handleLogin}
                disabled={loading}
                className="w-full py-3 text-lg font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {loading ? "登录中…" : "进入闯关 🎮"}
              </Button>
            </div>
          )}
        </CardContent>
        <CardFooter className="flex flex-col gap-2 text-center">
          <Button
            variant="link"
            size="sm"
            onClick={() => router.push("/parent")}
            className="text-sky-500 hover:text-sky-600"
          >
            家长查看学习报告
          </Button>
          <Button
            variant="link"
            size="sm"
            onClick={() => router.push("/teacher/login")}
            className="text-slate-500 hover:text-slate-600"
          >
            我是老师
          </Button>
          <Button
            variant="link"
            size="sm"
            onClick={() => router.push("/admin/login")}
            className="text-slate-400 hover:text-slate-600"
          >
            我是管理员
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}