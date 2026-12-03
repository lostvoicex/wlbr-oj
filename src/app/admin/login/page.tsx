"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandLogoFull, BRAND_NAME } from "@/components/brand";
import { api } from "@/lib/client";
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 sm:px-6 lg:px-8">
      <Link href="/" className="absolute top-5 left-5 text-sm text-muted-foreground hover:text-foreground">
        ← 返回学生端
      </Link>
      <BrandLogoFull height={48} className="mb-8" />
      <Card className="w-full max-w-md rounded-2xl shadow-lg border border-border/50">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold text-foreground">{BRAND_NAME}</CardTitle>
          <CardDescription className="text-muted-foreground">管理员登录 · 教师账号管理平台</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="admin-username" className="text-sm font-medium text-foreground">
              管理员用户名
            </Label>
            <Input
              id="admin-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              autoComplete="username"
              className="text-sm"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-password" className="text-sm font-medium text-foreground">
              密码
            </Label>
            <Input
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              autoComplete="current-password"
              onKeyDown={(e) => e.key === "Enter" && login()}
              className="text-sm"
            />
          </div>

          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}

          <Button
            onClick={login}
            disabled={loading}
            className="w-full py-3 text-lg font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {loading ? "登录中…" : "登录"}
          </Button>

          <p className="text-xs text-muted-foreground text-center">
            初始账号：admin / admin123（登录后请尽快修改）
          </p>
        </CardContent>
        <CardFooter className="flex flex-col gap-2 text-center">
          <Button variant="link" size="sm" onClick={() => router.push("/")} className="text-sky-500 hover:text-sky-600">
            学生入口
          </Button>
          <Button variant="link" size="sm" onClick={() => router.push("/teacher/login")} className="text-slate-500 hover:text-slate-600">
            我是老师
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}