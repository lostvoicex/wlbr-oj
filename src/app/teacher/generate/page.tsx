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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Plus, Loader2, CheckCircle, AlertCircle, FileText, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";

interface GenerationJob {
  id: number;
  status: "pending" | "running" | "completed" | "failed";
  log: string[];
  inserted: number[];
  failures: Array<{ type: string; error: string }>;
  insertedCount: number;
  failureCount: number;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
  params: {
    knowledgePoint: string;
    difficulty: number;
    language: string;
    type: string;
    examSys: string;
    examLevel: number | undefined;
    batchCounts: Record<string, number>;
    lessonText?: string;
    description?: string;
    style: string;
  };
}

export default function TeacherGeneratePage() {
  const router = useRouter();
  const [job, setJob] = useState<GenerationJob | null>(null);
  const [inFlight, setInFlight] = useState(false);
  const [polling, setPolling] = useState(false);
  const [formData, setFormData] = useState<{
    knowledgePoint: string;
    difficulty: number;
    language: string;
    type: string;
    examSys: string;
    examLevel: string;
    batchCounts: Record<string, number>;
    lessonText: string;
    description: string;
    style: string;
  }>({
    knowledgePoint: "",
    difficulty: 2,
    language: "cpp",
    type: "all",
    examSys: "none",
    examLevel: "",
    batchCounts: { choice: 15, multi: 10, judge: 10, program: 2 },
    lessonText: "",
    description: "",
    style: "story",
  });
  const [submitting, setSubmitting] = useState(false);
  const [showLessonInput, setShowLessonInput] = useState(false);

  // 轮询任务状态
  useEffect(() => {
    if (!polling) return;
    const interval = setInterval(() => {
      fetchJobStatus();
    }, 2000);
    return () => clearInterval(interval);
  }, [polling]);

  async function fetchJobStatus(jobId?: number) {
    try {
      const url = jobId ? `/api/teacher/generate?jobId=${jobId}` : "/api/teacher/generate";
      const res = await fetch(url, { credentials: "include" });
      const data = await res.json();
      if (data.ok) {
        setJob(data.job);
        setInFlight(data.inFlight);
        if (!data.inFlight && data.job) {
          setPolling(false);
          if (data.job.status === "completed") {
            toast.success(`出题完成！新增 ${data.job.insertedCount} 道题，失败 ${data.job.failureCount} 道`);
          } else if (data.job.status === "failed") {
            toast.error(data.job.error || "出题任务失败");
          }
        }
      } else if (res.status === 401) {
        router.push("/teacher/login");
      }
    } catch {
      // 静默失败，继续轮询
    }
  }

  async function handleSubmit() {
    if (!formData.knowledgePoint.trim() && !formData.lessonText.trim()) {
      toast.error("请填写知识点或上传教案");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/teacher/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (data.ok) {
        if (data.alreadyRunning) {
          toast.info("已有进行中的出题任务，正在为您续接进度");
          setPolling(true);
          fetchJobStatus(data.jobId);
        } else {
          toast.success("出题任务已启动，正在后台生成…");
          setPolling(true);
          fetchJobStatus(data.jobId);
        }
      } else {
        toast.error(data.error || "启动失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetry() {
    if (!job) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/teacher/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(job.params),
      });
      const data = await res.json();
      if (data.ok) {
        toast.success("任务已重新启动");
        setPolling(true);
        fetchJobStatus(data.jobId);
      } else {
        toast.error(data.error || "重试失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setSubmitting(false);
    }
  }

  function getStatusBadge(status: string) {
    const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
      pending: "outline",
      running: "default",
      completed: "secondary",
      failed: "destructive",
    };
    const labels: Record<string, string> = {
      pending: "排队中",
      running: "生成中",
      completed: "已完成",
      failed: "失败",
    };
    return (
      <Badge variant={variants[status] || "outline"} className="text-sm gap-1">
        {status === "running" && <Loader2 className="h-3 w-3 animate-spin" />}
        {status === "completed" && <CheckCircle className="h-3 w-3" />}
        {status === "failed" && <AlertCircle className="h-3 w-3" />}
        {labels[status] || status}
      </Badge>
    );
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
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/classes")}>我的班级</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/questions")}>题库管理</Button>
            <Button variant="default" size="sm" className="bg-primary text-primary-foreground whitespace-nowrap">AI 出题</Button>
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
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-primary" /> AI 智能出题
          </h1>
          <p className="text-muted-foreground mt-1">输入知识点或上传教案，AI 批量生成高质量题目，自动入库</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
          {/* 左侧：配置表单 */}
          <Card className="rounded-2xl border-border/50">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <FileText className="h-5 w-5" /> 出题配置
              </CardTitle>
              <CardDescription>必填项标有 *，建议先填写知识点，再调整题型数量</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* 知识点 / 教案模式切换 */}
              <div className="rounded-xl border border-border/50 p-4 bg-muted/30">
                <div className="flex items-center gap-3 mb-3">
                  <Button
                    variant={showLessonInput ? "default" : "outline"}
                    size="sm"
                    onClick={() => setShowLessonInput(true)}
                    className="gap-1"
                  >
                    <FileText className="h-3.5 w-3.5" /> 教案/课件模式
                  </Button>
                  <Button
                    variant={!showLessonInput ? "default" : "outline"}
                    size="sm"
                    onClick={() => setShowLessonInput(false)}
                    className="gap-1"
                  >
                    知识点模式
                  </Button>
                </div>
                {showLessonInput ? (
                  <div className="space-y-3">
                    <Label htmlFor="lesson-text" className="text-sm font-medium">教案/课件文本 *</Label>
                    <Textarea
                      id="lesson-text"
                      placeholder="粘贴教案、课件、PPT 大纲等文本内容，AI 将根据内容自动分析知识点并出题…"
                      value={formData.lessonText}
                      onChange={(e) => setFormData({ ...formData, lessonText: e.target.value })}
                      className="min-h-[150px] font-sans"
                      rows={8}
                    />
                    <Label htmlFor="description" className="text-sm font-medium">补充说明（可选）</Label>
                    <Textarea
                      id="description"
                      placeholder="例如：侧重基础概念考察、增加趣味性场景、贴合某次月考风格…"
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      className="min-h-[80px]"
                      rows={3}
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <Label htmlFor="knowledge-point" className="text-sm font-medium">知识点 *</Label>
                    <Input
                      id="knowledge-point"
                      placeholder="例如：变量与数据类型、循环结构、列表推导式…"
                      value={formData.knowledgePoint}
                      onChange={(e) => setFormData({ ...formData, knowledgePoint: e.target.value })}
                    />
                    <p className="text-xs text-muted-foreground">支持中英文，建议 5-20 字，越具体出题越精准</p>
                  </div>
                )}
              </div>

              {/* 基础参数 */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="difficulty" className="text-sm font-medium">难度等级 *</Label>
                  <Select value={String(formData.difficulty)} onValueChange={(v) => setFormData({ ...formData, difficulty: Number(v) })}>
                    <SelectTrigger id="difficulty"><SelectValue placeholder="选择难度" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 - 入门（基础语法、概念识记）</SelectItem>
                      <SelectItem value="2">2 - 简单（单一知识点应用）</SelectItem>
                      <SelectItem value="3">3 - 中等（组合应用、简单逻辑）</SelectItem>
                      <SelectItem value="4">4 - 困难（多知识点综合、算法思维）</SelectItem>
                      <SelectItem value="5">5 - 地狱（竞赛级、极限优化）</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="language" className="text-sm font-medium">编程语言 *</Label>
                  <Select value={formData.language} onValueChange={(v) => setFormData({ ...formData, language: v })}>
                    <SelectTrigger id="language"><SelectValue placeholder="选择语言" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cpp">C++ (GNU++17)</SelectItem>
                      <SelectItem value="python">Python 3.10</SelectItem>
                      <SelectItem value="both">双语版（同时生成 C++ 和 Python）</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="type" className="text-sm font-medium">题型范围 *</Label>
                  <Select value={formData.type} onValueChange={(v) => setFormData({ ...formData, type: v })}>
                    <SelectTrigger id="type"><SelectValue placeholder="选择题型" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">全题型（按下方数量各生成）</SelectItem>
                      <SelectItem value="choice">仅单选题</SelectItem>
                      <SelectItem value="multi">仅多选题</SelectItem>
                      <SelectItem value="judge">仅判断题</SelectItem>
                      <SelectItem value="program">仅编程题</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="style" className="text-sm font-medium">题面风格</Label>
                  <Select value={formData.style} onValueChange={(v) => setFormData({ ...formData, style: v })}>
                    <SelectTrigger id="style"><SelectValue placeholder="选择风格" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="story">趣味故事风（适合中小学生）</SelectItem>
                      <SelectItem value="luogu">洛谷标准风（适合竞赛训练）</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* 题量配置 */}
              <div className="space-y-3 rounded-xl border border-border/50 p-4 bg-muted/30">
                <Label className="text-sm font-medium flex items-center gap-1">题量配置 <span className="text-muted-foreground">(总题量 1-40，单题型 0-20，编程题 0-10)</span></Label>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { key: "choice", label: "单选题", max: 20, default: 15 },
                    { key: "multi", label: "多选题", max: 20, default: 10 },
                    { key: "judge", label: "判断题", max: 20, default: 10 },
                    { key: "program", label: "编程题", max: 10, default: 2 },
                  ].map(({ key, label, max, default: def }) => (
                    <div key={key} className="space-y-1">
                      <Label htmlFor={key} className="text-xs text-muted-foreground">{label}</Label>
                      <Input
                        id={key}
                        type="number"
                        min={0}
                        max={max}
                        value={formData.batchCounts[key]}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(max, Number(e.target.value) || 0));
                          setFormData({ ...formData, batchCounts: { ...formData.batchCounts, [key]: val } });
                        }}
                        className="text-center text-lg font-medium"
                      />
                    </div>
                  ))}
                </div>
                <div className="text-right text-sm font-medium text-primary mt-2">
                  总计：{Object.values(formData.batchCounts).reduce((a, b) => a + b, 0)} 道题
                </div>
              </div>

              {/* 考试体系（可选） */}
              <div className="space-y-3 rounded-xl border border-border/50 p-4 bg-muted/30">
                <Label className="text-sm font-medium">关联考试体系（可选，用于标注题目来源）</Label>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="exam-sys" className="text-xs text-muted-foreground">考试体系</Label>
                    <Select value={formData.examSys} onValueChange={(v) => setFormData({ ...formData, examSys: v })}>
                      <SelectTrigger id="exam-sys"><SelectValue placeholder="选择体系" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">无</SelectItem>
                        <SelectItem value="CSP-J">CSP-J (入门级)</SelectItem>
                        <SelectItem value="CSP-S">CSP-S (提高级)</SelectItem>
                        <SelectItem value="NOIP">NOIP</SelectItem>
                        <SelectItem value="蓝桥杯">蓝桥杯</SelectItem>
                        <SelectItem value="CCF">CCF 认证</SelectItem>
                        <SelectItem value="其他">其他</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="exam-level" className="text-xs text-muted-foreground">等级/级别</Label>
                    <Input
                      id="exam-level"
                      type="number"
                      min={1}
                      max={10}
                      placeholder="如：1、2、3…"
                      value={formData.examLevel}
                      onChange={(e) => setFormData({ ...formData, examLevel: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* 提交按钮 */}
              <Button
                onClick={handleSubmit}
                disabled={submitting || inFlight}
                className="w-full py-3 text-lg font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 gap-2"
                style={{ minHeight: "52px" }}
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" /> 启动中…
                  </>
                ) : inFlight ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" /> 生成进行中…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-5 w-5" /> 开始 AI 出题
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          {/* 右侧：任务进度 */}
          <Card className="rounded-2xl border-border/50 sticky top-20 h-fit">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Loader2 className="h-5 w-5 text-primary" /> 任务进度
              </CardTitle>
              <CardDescription>实时查看出题日志，完成后自动刷新题库</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {job ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">任务状态</span>
                    {getStatusBadge(job.status)}
                  </div>

                  {job.status === "running" && (
                    <div className="space-y-2">
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(95, (job.insertedCount / Math.max(1, job.insertedCount + job.failureCount)) * 100)}%` }}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground text-right">
                        已生成 {job.insertedCount} 道 · 失败 {job.failureCount} 道
                      </p>
                    </div>
                  )}

                  {job.status === "completed" && (
                    <div className="rounded-lg bg-green-50 p-3 border border-green-100">
                      <p className="font-medium text-green-700">出题完成！</p>
                      <p className="text-sm text-green-600 mt-1">
                        成功入库 {job.insertedCount} 道题 · 失败 {job.failureCount} 道
                      </p>
                      <Button variant="outline" size="sm" onClick={() => router.push("/teacher/questions")} className="mt-2 w-full gap-1">
                        前往题库查看
                      </Button>
                    </div>
                  )}

                  {job.status === "failed" && (
                    <div className="rounded-lg bg-red-50 p-3 border border-red-100">
                      <p className="font-medium text-red-700">出题失败</p>
                      <p className="text-sm text-red-600 mt-1">{job.error || "未知错误"}</p>
                      <Button variant="outline" size="sm" onClick={handleRetry} className="mt-2 w-full gap-1">
                        重试一次
                      </Button>
                    </div>
                  )}

                  {/* 实时日志 */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">实时日志</span>
                      <Badge variant="outline" className="text-xs">{job.log.length} 条</Badge>
                    </div>
                    <div className="h-64 overflow-y-auto bg-muted/50 rounded-lg p-3 font-mono text-xs text-foreground font-sans">
                      {job.log.length === 0 ? (
                        <p className="text-muted-foreground text-center py-8">等待日志…</p>
                      ) : (
                        <div className="space-y-1">
                          {job.log.slice(-50).map((line, i) => (
                            <div key={i} className="text-[11px] leading-relaxed whitespace-pre-wrap break-all">
                              {line}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {job.failures.length > 0 && (
                    <div className="space-y-2 rounded-lg bg-red-50 p-3 border border-red-100">
                      <p className="font-medium text-red-700">失败详情 ({job.failures.length} 项)</p>
                      <div className="max-h-40 overflow-y-auto space-y-1 mt-2">
                        {job.failures.map((f, i) => (
                          <div key={i} className="text-xs text-red-600 bg-red-50/50 p-2 rounded">
                            <span className="font-mono">[{f.type}]</span> {f.error}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  <Sparkles className="h-12 w-12 mx-auto mb-3 text-primary/30" />
                  <p className="mb-1">暂无运行中的任务</p>
                  <p className="text-sm">配置左侧参数，点击「开始 AI 出题」启动</p>
                </div>
              )}
            </CardContent>
          </Card>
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