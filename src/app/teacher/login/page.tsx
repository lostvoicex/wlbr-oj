"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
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

export default function TeacherLogin() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function login() {
    setError("");
    setLoading(true);
    try {
      const r = await api<{ ok: boolean; token?: string; teacher?: any }>(
        "/api/teacher/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password }),
        }
      );
      if (r.ok && r.token) {
        localStorage.setItem(
          "oj_teacher",
          JSON.stringify({ token: r.token, teacher: r.teacher })
        );
        router.replace("/teacher");
      } else {
        setError("用户名或密码不对哦，请再试一次");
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
            {BRAND_NAME} · 教师工作台
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            请使用管理员分配的教师账号登录 · 演示教师 demo / demo123
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            <Label htmlFor="teacher-username" className="text-sm font-medium text-foreground">
              登录用户名
            </Label>
            <Input
              id="teacher-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="例如 demo"
              className="text-base"
            />
          </div>
          <div className="space-y-3">
            <Label htmlFor="teacher-password" className="text-sm font-medium text-foreground">
              登录密码
            </Label>
            <Input
              id="teacher-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && login()}
              placeholder="请输入密码"
              className="text-base"
            />
          </div>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <Button
            onClick={login}
            disabled={loading}
            className="w-full py-3 text-lg font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {loading ? "验证中…" : "登录"}
          </Button>
        </CardContent>
        <CardFooter className="flex flex-col gap-2 text-center">
          <Button
            variant="link"
            size="sm"
            onClick={() => router.push("/")}
            className="text-sky-500 hover:text-sky-600"
          >
            ← 学生入口
          </Button>
          <Button
            variant="link"
            size="sm"
            onClick={() => router.push("/admin/login")}
            className="text-slate-500 hover:text-slate-600"
          >
            我是管理员
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}