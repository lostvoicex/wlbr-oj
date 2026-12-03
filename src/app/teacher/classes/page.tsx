"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Copy, AlertCircle, CheckCircle } from "lucide-react";
import { toast } from "sonner";

interface ClassItem {
  id: number;
  name: string;
  code: string;
  studentCount: number;
  students?: Array<{ id: number; name: string }>;
}

export default function TeacherClassesPage() {
  const router = useRouter();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newClassName, setNewClassName] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    fetchClasses();
  }, []);

  async function fetchClasses() {
    try {
      const res = await fetch("/api/teacher/classes", { credentials: "include" });
      const data = await res.json();
      if (data.ok) {
        setClasses(data.classes);
      } else if (res.status === 401) {
        router.push("/teacher/login");
      } else {
        toast.error(data.error || "加载班级失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateClass() {
    if (!newClassName.trim()) {
      toast.error("班级名不能为空");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/teacher/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: newClassName.trim() }),
      });
      const data = await res.json();
      if (data.ok) {
        toast.success(`班级创建成功！班级码：${data.code}`);
        setNewClassName("");
        setShowCreate(false);
        fetchClasses();
      } else {
        toast.error(data.error || "创建失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteClass(id: number) {
    if (!confirm("确定要删除这个班级吗？学生数据也会一并删除，不可恢复。")) return;
    try {
      const res = await fetch(`/api/teacher/classes/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json();
      if (data.ok) {
        toast.success("班级已删除");
        fetchClasses();
      } else {
        toast.error(data.error || "删除失败");
      }
    } catch {
      toast.error("网络错误");
    }
  }

  async function copyClassCode(code: string) {
    await navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1500);
    toast.success("班级码已复制");
  }

  return (
    <div className="min-h-screen bg-background font-sans">
      {/* 顶部导航栏 */}
      <header className="sticky top-0 z-40 w-full border-b border-border/50 bg-background/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Button variant="ghost" size="icon" onClick={() => router.back()} className="md:hidden">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
            </Button>
            <BrandLogo size={36} />
            <span className="hidden sm:block text-lg font-bold text-foreground">{BRAND_NAME}</span>
          </div>
          <nav className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>
              概览
            </Button>
            <Button variant="default" size="sm" className="bg-primary text-primary-foreground">
              我的班级
            </Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/questions")}>
              题库管理
            </Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/generate")}>
              AI 出题
            </Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/assignments")}>
              作业布置
            </Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/analytics")}>
              学情分析
            </Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/students")}>
              学生档案
            </Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/settings")}>
              设置
            </Button>
            <Button variant="outline" size="sm" onClick={() => router.push("/teacher/login")}>
              退出登录
            </Button>
          </nav>
        </div>
      </header>

      {/* 页面主体 */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-foreground">我的班级</h1>
          <p className="text-muted-foreground mt-1">管理班级、查看学生、获取班级邀请码</p>
        </div>

        {/* 创建班级卡片/列表 */}
        <div className="space-y-4">
          {/* 创建新班级卡片 */}
          <Card className="rounded-2xl border-border/50 bg-gradient-to-br from-primary/5 to-primary/10">
            <CardContent className="pt-6">
              {showCreate ? (
                <form onSubmit={(e) => { e.preventDefault(); handleCreateClass(); }} className="flex flex-col sm:flex-row gap-3 max-w-xl">
                  <Label htmlFor="new-class-name" className="sr-only">新班级名称</Label>
                  <Input
                    id="new-class-name"
                    placeholder="输入新班级名称（如：三年级 2 班）"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleCreateClass()}
                    className="flex-1"
                    autoFocus
                  />
                  <Button type="submit" disabled={creating} className="whitespace-nowrap">
                    {creating ? "创建中…" : "确定创建"}
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setShowCreate(false)} className="whitespace-nowrap">
                    取消
                  </Button>
                </form>
              ) : (
                <Button onClick={() => setShowCreate(true)} className="w-full sm:w-auto justify-start gap-2">
                  <Plus className="h-4 w-4" /> 新建班级
                </Button>
              )}
            </CardContent>
          </Card>

          {/* 班级列表 */}
          {loading ? (
            <Card className="rounded-2xl">
              <CardContent className="py-12 text-center text-muted-foreground">加载中…</CardContent>
            </Card>
          ) : classes.length === 0 ? (
            <Card className="rounded-2xl border-dashed border-border/50">
              <CardContent className="py-12 text-center">
                <Plus className="h-12 w-12 mx-auto text-muted-foreground/50 mb-3" />
                <p className="text-muted-foreground">暂无班级，点击上方「新建班级」创建第一个班级</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {classes.map((cls) => (
                <Card key={cls.id} className="rounded-2xl border-border/50 hover:shadow-md transition-shadow">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-lg">{cls.name}</CardTitle>
                        <CardDescription className="mt-1">
                          {cls.studentCount} 名学生 · 班级码：<span className="font-mono font-medium text-primary">{cls.code}</span>
                        </CardDescription>
                      </div>
                      <Badge variant="secondary" className="text-xs">
                        {cls.studentCount} 人
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="pb-2">
                    <div className="flex flex-wrap gap-2 mb-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => copyClassCode(cls.code)}
                        disabled={copiedCode === cls.code}
                        className="gap-1"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedCode === cls.code ? (
                          <>
                            <CheckCircle className="h-3.5 w-3.5 text-green-500" /> 已复制
                          </>
                        ) : (
                          "复制班级码"
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => router.push(`/teacher/classes/${cls.id}`)}
                        className="text-primary hover:bg-primary/10 gap-1"
                      >
                        查看学生
                      </Button>
                    </div>
                    {cls.students && cls.students.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {cls.students.slice(0, 6).map((s) => (
                          <Badge key={s.id} variant="outline" className="text-xs h-5 px-2">
                            {s.name}
                          </Badge>
                        ))}
                        {cls.students.length > 6 && (
                          <Badge variant="secondary" className="text-xs h-5 px-2">
                            +{cls.students.length - 6}
                          </Badge>
                        )}
                      </div>
                    )}
                  </CardContent>
                  <CardFooter className="pt-0 flex justify-end">
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => handleDeleteClass(cls.id)}
                      className="gap-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> 删除
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* 页脚 */}
      <footer className="border-t border-border/50 mt-12">
        <div className="mx-auto max-w-7xl px-4 py-6 text-center text-sm text-muted-foreground">
          © 2024 {BRAND_NAME} · 教师工作台
        </div>
      </footer>
    </div>
  );
}