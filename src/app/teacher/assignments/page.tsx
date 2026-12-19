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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Checkbox,
} from "@/components/ui/checkbox";
import { Plus, Calendar, Clock, Trash2, Edit, Eye, Copy, Download, Send } from "lucide-react";
import { toast } from "sonner";
import { teacherApi } from "@/lib/teacher-client";

interface Assignment {
  id: number;
  classId: number;
  className: string;
  teacherId: number;
  title: string;
  questions: number[];
  questionCount: number;
  deadline: string | null;
  publishAt: string | null;
  status: "draft" | "scheduled" | "published" | "closed";
  createdAt: string;
  updatedAt: string;
  submitCount: number;
  completedCount: number;
}

interface ClassItem {
  id: number;
  name: string;
  code: string;
}

interface QuestionItem {
  id: number;
  title: string;
  type: string;
  difficulty: number;
}

const STATUS_LABELS: Record<string, string> = {
  draft: "草稿",
  scheduled: "定时发布",
  published: "进行中",
  closed: "已结束",
};
const STATUS_VARIANTS: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  draft: "outline",
  scheduled: "default",
  published: "secondary",
  closed: "destructive",
};

export default function TeacherAssignmentsPage() {
  const router = useRouter();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // 表单状态
  const [formData, setFormData] = useState({
    classId: "",
    title: "",
    publishAt: "",
    deadline: "",
    questionIds: [] as number[],
  });

  useEffect(() => {
    fetchData();
  }, [classFilter, statusFilter]);

  async function fetchData() {
    setLoading(true);
    try {
      const [assignData, classData, quesData] = await Promise.all([
        teacherApi<{ ok: boolean; assignments?: Assignment[]; error?: string }>(`/api/teacher/assignments${classFilter && classFilter !== "all" ? `?classId=${classFilter}` : ""}`),
        teacherApi<{ ok: boolean; classes?: any[] }>(`/api/teacher/classes`),
        teacherApi<{ ok: boolean; questions?: any[] }>(`/api/teacher/questions?onlyNew=1`),
      ]);
      if (assignData.ok) setAssignments(assignData.assignments || []);
      if (classData.ok) setClasses(classData.classes || []);
      if (quesData.ok) setQuestions(quesData.questions || []);
    } catch (e: any) {
      if (e?.status === 401) { router.push("/teacher/login"); return; }
      toast.error(e?.message || "网络错误");
    } finally {
      setLoading(false);
    }
  }

  function openCreateDialog() {
    setFormData({ classId: "", title: "", publishAt: "", deadline: "", questionIds: [] });
    setEditingAssignment(null);
    setShowCreateDialog(true);
  }

  function openEditDialog(assignment: Assignment) {
    setEditingAssignment(assignment);
    setFormData({
      classId: String(assignment.classId),
      title: assignment.title,
      publishAt: assignment.publishAt ? assignment.publishAt.slice(0, 16) : "",
      deadline: assignment.deadline ? assignment.deadline.slice(0, 16) : "",
      questionIds: assignment.questions,
    });
    setShowCreateDialog(true);
  }

  async function handleSubmit() {
    if (!formData.classId) { toast.error("请选择班级"); return; }
    if (!formData.title.trim()) { toast.error("任务名称不能为空"); return; }
    if (formData.questionIds.length === 0) { toast.error("请至少选择一道题目"); return; }
    if (formData.publishAt && formData.deadline && formData.deadline <= formData.publishAt) {
      toast.error("截止时间必须晚于发布时间"); return;
    }

    setSubmitting(true);
    try {
      const url = editingAssignment ? `/api/teacher/assignments/${editingAssignment.id}` : "/api/teacher/assignments";
      const method = editingAssignment ? "PUT" : "POST";
      const data = await teacherApi<{ ok: boolean; error?: string }>(url, {
        method,
        body: JSON.stringify({
          classId: Number(formData.classId),
          title: formData.title.trim(),
          publishAt: formData.publishAt || null,
          deadline: formData.deadline || null,
          questionIds: formData.questionIds,
        }),
      });
      if (data.ok) {
        toast.success(editingAssignment ? "任务已更新" : "任务创建成功");
        setShowCreateDialog(false);
        fetchData();
      } else {
        toast.error(data.error || "操作失败");
      }
    } catch (e: any) {
      if (e?.status === 401) { router.push("/teacher/login"); return; }
      toast.error(e?.message || "网络错误");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("确定要删除这个任务吗？")) return;
    try {
      const data = await teacherApi<{ ok: boolean; error?: string }>(`/api/teacher/assignments/${id}`, {
        method: "DELETE",
      });
      if (data.ok) {
        toast.success("任务已删除");
        fetchData();
      } else {
        toast.error(data.error || "删除失败");
      }
    } catch (e: any) {
      if (e?.status === 401) { router.push("/teacher/login"); return; }
      toast.error(e?.message || "网络错误");
    }
  }

  function getStatusBadge(status: string) {
    return (
      <Badge variant={STATUS_VARIANTS[status] || "outline"} className="text-xs">
        {STATUS_LABELS[status] || status}
      </Badge>
    );
  }

  function formatDateTime(iso: string | null) {
    if (!iso) return "—";
    const d = new Date(iso);
    return d.toLocaleString("zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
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
          <nav className="flex items-center gap-1 overflow-x-auto pb-1">
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>概览</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>我的班级</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/questions")}>题库管理</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>AI 出题</Button>
            <Button variant="default" size="sm" className="bg-primary text-primary-foreground whitespace-nowrap">作业布置</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>学情分析</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>学生档案</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>设置</Button>
            <Button variant="outline" size="sm" onClick={() => router.push("/teacher/login")}>退出登录</Button>
          </nav>
        </div>
      </header>

      {/* 页面主体 */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <Send className="h-6 w-6 text-primary" /> 作业布置
            </h1>
            <p className="text-muted-foreground mt-1">创建、管理作业任务，设置发布/截止时间，自动推送给学生</p>
          </div>
          <Button onClick={openCreateDialog} className="gap-1">
            <Plus className="h-3.5 w-3.5" /> 新建任务
          </Button>
        </div>

        {/* 筛选栏 */}
        <Card className="rounded-2xl border-border/50 mb-4">
          <CardContent className="pt-4 pb-2">
            <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
              <Select value={classFilter} onValueChange={setClassFilter}>
                <SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="全部班级" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部班级</SelectItem>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-40"><SelectValue placeholder="全部状态" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部</SelectItem>
                  <SelectItem value="draft">草稿</SelectItem>
                  <SelectItem value="scheduled">定时发布</SelectItem>
                  <SelectItem value="published">进行中</SelectItem>
                  <SelectItem value="closed">已结束</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* 任务列表 */}
        <Card className="rounded-2xl border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">任务列表（共 {assignments.length} 个）</CardTitle>
            <CardDescription>草稿可编辑，定时发布会在发布时间自动推送，进行中不可修改题目</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="py-12 text-center text-muted-foreground">加载中…</div>
            ) : assignments.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">
                <p className="mb-2">暂无作业任务</p>
                <Button onClick={openCreateDialog} className="gap-1">
                  <Plus className="h-3.5 w-3.5" /> 创建第一个任务
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">ID</TableHead>
                      <TableHead>任务标题</TableHead>
                      <TableHead className="w-36">班级</TableHead>
                      <TableHead className="w-20">题数</TableHead>
                      <TableHead className="w-28">发布时间</TableHead>
                      <TableHead className="w-28">截止时间</TableHead>
                      <TableHead className="w-24">状态</TableHead>
                      <TableHead className="w-28">进度</TableHead>
                      <TableHead className="w-32">创建时间</TableHead>
                      <TableHead className="w-32 text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assignments.map((a) => (
                      <TableRow key={a.id} className="hover:bg-muted/50">
                        <TableCell className="font-mono text-sm text-muted-foreground">{a.id}</TableCell>
                        <TableCell className="font-medium truncate max-w-xs" title={a.title}>{a.title}</TableCell>
                        <TableCell className="text-sm">{a.className}</TableCell>
                        <TableCell className="font-mono text-center">{a.questionCount}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{formatDateTime(a.publishAt)}</TableCell>
                        <TableCell className="text-sm font-medium text-primary">{formatDateTime(a.deadline)}</TableCell>
                        <TableCell>{getStatusBadge(a.status)}</TableCell>
                        <TableCell className="text-sm">
                          {a.submitCount > 0 ? (
                            <>
                              <span className={a.completedCount === a.submitCount ? "text-green-600" : "text-primary"}>
                                {a.completedCount}/{a.submitCount}
                              </span>
                              <span className="text-muted-foreground ml-1">
                                ({Math.round((a.completedCount / a.submitCount) * 100)}%)
                              </span>
                            </>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {new Date(a.createdAt).toLocaleString("zh-CN")}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="icon" onClick={() => router.push(`/teacher`)} title="返回工作台">
                              <Eye className="h-4 w-4" />
                            </Button>
                            {(a.status === "draft" || a.status === "scheduled") && (
                              <>
                                <Button variant="ghost" size="icon" onClick={() => openEditDialog(a)} title="编辑">
                                  <Edit className="h-4 w-4" />
                                </Button>
                                <Button variant="ghost" size="icon" onClick={() => handleDelete(a.id)} className="text-destructive hover:bg-destructive/10" title="删除">
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </>
                            )}
                            <Button variant="ghost" size="icon" onClick={() => {
                              navigator.clipboard.writeText(String(a.id));
                              toast.success("任务 ID 已复制");
                            }} title="复制 ID">
                              <Copy className="h-4 w-4" />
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

      {/* 创建/编辑弹窗 */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingAssignment ? "编辑作业任务" : "新建作业任务"}</DialogTitle>
            <DialogDescription>
              {editingAssignment
                ? "修改任务信息，进行中的任务不可修改题目"
                : "选择班级、设置时间、挑选题目，创建后可设为定时发布"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="assign-class" className="text-sm font-medium">班级 *</Label>
              <Select value={formData.classId} onValueChange={(v) => setFormData({ ...formData, classId: v })}>
                <SelectTrigger id="assign-class"><SelectValue placeholder="选择班级" /></SelectTrigger>
                <SelectContent>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name} (码: {c.code})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="assign-title" className="text-sm font-medium">任务名称 *</Label>
              <Input
                id="assign-title"
                placeholder="例如：第 3 章 循环结构 课后练习"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                maxLength={80}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="assign-publish" className="text-sm font-medium">发布时间（可选）</Label>
                <Input
                  id="assign-publish"
                  type="datetime-local"
                  value={formData.publishAt}
                  onChange={(e) => setFormData({ ...formData, publishAt: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">留空则立即发布</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="assign-deadline" className="text-sm font-medium">截止时间 *</Label>
                <Input
                  id="assign-deadline"
                  type="datetime-local"
                  value={formData.deadline}
                  onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium">选择题目 * <span className="text-muted-foreground">(已选 {formData.questionIds.length} 道)</span></Label>
              <div className="max-h-64 overflow-y-auto border border-border/50 rounded-lg p-3 space-y-2">
                {questions.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">暂无可用题目，请先在「题库管理」或「AI 出题」中添加题目</p>
                ) : (
                  questions.map((q) => (
                    <label key={q.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 cursor-pointer transition-colors">
                      <Checkbox
                        checked={formData.questionIds.includes(q.id)}
                        onCheckedChange={(checked) => {
                          setFormData({
                            ...formData,
                            questionIds: checked
                              ? [...formData.questionIds, q.id]
                              : formData.questionIds.filter((id) => id !== q.id),
                          });
                        }}
                      />
                      <span className="text-sm font-medium truncate flex-1">{q.title}</span>
                      <Badge variant="outline" className="text-xs ml-2">{q.type === "program" ? "编程" : q.type === "choice" ? "单选" : q.type === "multi" ? "多选" : "判断"}</Badge>
                      <Badge variant="secondary" className="text-xs">{q.difficulty}★</Badge>
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowCreateDialog(false)}>取消</Button>
            <Button onClick={handleSubmit} disabled={submitting} className="gap-1">
              {submitting ? <span>保存中…</span> : editingAssignment ? "保存修改" : "创建任务"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 页脚 */}
      <footer className="border-t border-border/50 mt-12">
        <div className="mx-auto max-w-7xl px-4 py-6 text-center text-sm text-muted-foreground">
          © 2024 {BRAND_NAME} · 教师工作台
        </div>
      </footer>
    </div>
  );
}