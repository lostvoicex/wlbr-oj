"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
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
import { Plus, Trash2, Copy, ArrowLeft, Edit, UserPlus, Download, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

interface Student {
  id: number;
  name: string;
  password: string;
  createdAt: string;
}

interface ClassDetail {
  id: number;
  name: string;
  code: string;
  students: Student[];
}

export default function TeacherClassDetailPage() {
  const params = useParams();
  const router = useRouter();
  const classId = Number(params.id);
  const [classData, setClassData] = useState<ClassDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [addingStudent, setAddingStudent] = useState(false);
  const [newStudentName, setNewStudentName] = useState("");
  const [newStudentPassword, setNewStudentPassword] = useState("");
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [msgStudent, setMsgStudent] = useState<Student | null>(null);
  const [msgText, setMsgText] = useState("");
  const [msgSaving, setMsgSaving] = useState(false);

  useEffect(() => {
    fetchClassDetail();
  }, [classId]);

  async function fetchClassDetail() {
    try {
      const res = await fetch(`/api/teacher/classes/${classId}`, { credentials: "include" });
      const data = await res.json();
      if (data.ok) {
        setClassData(data.class);
      } else if (res.status === 401) {
        router.push("/teacher/login");
      } else {
        toast.error(data.error || "加载班级详情失败");
        router.push("/teacher/classes");
      }
    } catch {
      toast.error("网络错误");
      router.push("/teacher/classes");
    } finally {
      setLoading(false);
    }
  }

  async function handleAddStudent() {
    if (!newStudentName.trim() || !newStudentPassword.trim()) {
      toast.error("姓名和密码都不能为空");
      return;
    }
    setAddingStudent(true);
    try {
      const res = await fetch(`/api/teacher/classes/${classId}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: newStudentName.trim(), password: newStudentPassword.trim() }),
      });
      const data = await res.json();
      if (data.ok) {
        toast.success(`学生 ${newStudentName} 添加成功`);
        setNewStudentName("");
        setNewStudentPassword("");
        setShowAddStudent(false);
        fetchClassDetail();
      } else {
        toast.error(data.error || "添加失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setAddingStudent(false);
    }
  }

  async function handleDeleteStudent(studentId: number) {
    if (!confirm("确定要删除这个学生吗？")) return;
    try {
      const res = await fetch(`/api/teacher/classes/${classId}/students/${studentId}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json();
      if (data.ok) {
        toast.success("学生已删除");
        fetchClassDetail();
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

  async function openMessage(student: Student) {
    setMsgStudent(student);
    setMsgText("");
    try {
      const res = await fetch(`/api/teacher/student-message?studentId=${student.id}`, { credentials: "include" });
      const data = await res.json();
      if (data.ok) setMsgText(data.message || "");
    } catch {}
  }

  async function saveMessage() {
    if (!msgStudent) return;
    setMsgSaving(true);
    try {
      const res = await fetch("/api/teacher/student-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ studentId: msgStudent.id, message: msgText }),
      });
      const data = await res.json();
      if (data.ok) {
        toast.success("寄语已保存");
        setMsgStudent(null);
      } else {
        toast.error(data.error || "保存失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setMsgSaving(false);
    }
  }

  async function exportStudentList() {
    if (!classData) return;
    const csv = [
      ["学号", "姓名", "初始密码", "创建时间"],
      ...classData.students.map((s) => [s.id, s.name, s.password, new Date(s.createdAt).toLocaleString("zh-CN")]),
    ].map((row) => row.map((v) => `"${v}"`).join(",")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${classData.name}_学生名单_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("学生名单已导出 CSV");
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent mx-auto mb-3" />
          <p className="text-muted-foreground">加载班级详情…</p>
        </div>
      </div>
    );
  }

  if (!classData) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="max-w-md w-full mx-4">
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">班级不存在或已被删除</p>
            <Button onClick={() => router.push("/teacher/classes")} className="mt-4 w-full">
              返回班级列表
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background font-sans">
      {/* 顶部导航栏 */}
      <header className="sticky top-0 z-40 w-full border-b border-border/50 bg-background/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => router.push("/teacher/classes")}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <BrandLogo size={32} />
            <span className="hidden sm:block text-lg font-bold text-foreground">{BRAND_NAME}</span>
          </div>
          <nav className="flex items-center gap-1 overflow-x-auto pb-1">
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>概览</Button>
            <Button variant="default" size="sm" className="bg-primary text-primary-foreground whitespace-nowrap">我的班级</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/questions")}>题库管理</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/generate")}>AI 出题</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/assignments")}>作业布置</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/analytics")}>学情分析</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/students")}>学生档案</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/settings")}>设置</Button>
            <Button variant="outline" size="sm" onClick={() => router.push("/teacher/login")}>退出登录</Button>
          </nav>
        </div>
      </header>

      {/* 页面主体 */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* 班级信息头部 */}
        <Card className="rounded-2xl border-border/50 mb-6 bg-gradient-to-r from-primary/5 to-primary/10">
          <CardContent className="pt-6 pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-foreground">{classData.name}</h1>
                <div className="flex flex-wrap items-center gap-4 mt-2 text-sm text-muted-foreground">
                  <span>班级码：<span className="font-mono font-medium text-primary">{classData.code}</span></span>
                  <span>学生数：<span className="font-medium text-foreground">{classData.students.length}</span> 人</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => copyClassCode(classData.code)} disabled={copiedCode === classData.code} className="gap-1">
                  <Copy className="h-3.5 w-3.5" />
                  {copiedCode === classData.code ? "已复制" : "复制班级码"}
                </Button>
                <Button variant="outline" size="sm" onClick={exportStudentList} className="gap-1">
                  <Download className="h-3.5 w-3.5" /> 导出名单
                </Button>
                <Button variant="default" size="sm" onClick={() => setShowAddStudent(true)} className="gap-1">
                  <UserPlus className="h-3.5 w-3.5" /> 添加学生
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 添加学生表单 */}
        {showAddStudent && (
          <Card className="rounded-2xl border-border/50 mb-6 bg-green-50 border-green-100">
            <CardContent className="pt-6">
              <form onSubmit={(e) => { e.preventDefault(); handleAddStudent(); }} className="flex flex-col sm:flex-row gap-3 max-w-2xl">
                <Label htmlFor="student-name" className="sr-only">学生姓名</Label>
                <Input
                  id="student-name"
                  placeholder="学生姓名"
                  value={newStudentName}
                  onChange={(e) => setNewStudentName(e.target.value)}
                  className="flex-1"
                  autoFocus
                />
                <Label htmlFor="student-password" className="sr-only">初始密码</Label>
                <Input
                  id="student-password"
                  type="password"
                  placeholder="设置初始密码（4-16位）"
                  value={newStudentPassword}
                  onChange={(e) => setNewStudentPassword(e.target.value)}
                  minLength={4}
                  maxLength={16}
                  className="flex-1"
                />
                <Button type="submit" disabled={addingStudent} className="whitespace-nowrap">
                  {addingStudent ? "添加中…" : "确定添加"}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setShowAddStudent(false)} className="whitespace-nowrap">
                  取消
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {/* 学生列表 */}
        <Card className="rounded-2xl border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">学生名单（{classData.students.length} 人）</CardTitle>
            <CardDescription>点击密码可复制，建议定期导出名单备份</CardDescription>
          </CardHeader>
          <CardContent>
            {classData.students.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">
                <p className="mb-2">暂无学生</p>
                <Button variant="outline" onClick={() => setShowAddStudent(true)} className="gap-1">
                  <UserPlus className="h-3.5 w-3.5" /> 添加第一个学生
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">学号</TableHead>
                      <TableHead>姓名</TableHead>
                      <TableHead className="w-48">初始密码</TableHead>
                      <TableHead className="w-48">创建时间</TableHead>
                      <TableHead className="w-24 text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {classData.students.map((student) => (
                      <TableRow key={student.id} className="hover:bg-muted/50">
                        <TableCell className="font-mono text-sm text-muted-foreground">{student.id}</TableCell>
                        <TableCell className="font-medium">{student.name}</TableCell>
                        <TableCell>
                          <code className="bg-muted px-2 py-1 rounded text-sm font-mono cursor-pointer hover:bg-muted/80 transition-colors"
                            onClick={() => {
                              navigator.clipboard.writeText(student.password);
                              toast.success("密码已复制");
                            }}
                            title="点击复制密码">
                            {student.password}
                          </code>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {new Date(student.createdAt).toLocaleString("zh-CN")}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openMessage(student)}
                              className="h-8 w-8 text-primary hover:bg-primary/10"
                              title="编辑寄语"
                            >
                              <MessageSquare className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDeleteStudent(student.id)}
                              className="text-destructive hover:bg-destructive/10 h-8 w-8"
                              title="删除学生"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* 页脚 */}
      <footer className="border-t border-border/50 mt-12">
        <div className="mx-auto max-w-7xl px-4 py-6 text-center text-sm text-muted-foreground">
          © 2024 {BRAND_NAME} · 教师工作台
        </div>
      </footer>

      {/* 教师寄语编辑弹窗 */}
      <Dialog open={!!msgStudent} onOpenChange={(open) => !open && setMsgStudent(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>给 {msgStudent?.name} 的家长寄语</DialogTitle>
          </DialogHeader>
          <Textarea
            value={msgText}
            onChange={(e) => setMsgText(e.target.value)}
            placeholder="写给家长的话，比如：小明这周进步很大，循环结构掌握得不错，建议多练习数组相关题目……"
            rows={5}
            maxLength={500}
            className="resize-none"
          />
          <p className="text-right text-xs text-muted-foreground">{msgText.length}/500</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMsgStudent(null)}>取消</Button>
            <Button onClick={saveMessage} disabled={msgSaving}>
              {msgSaving ? "保存中…" : "保存寄语"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}