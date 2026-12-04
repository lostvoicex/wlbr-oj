"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DIFF_LABELS, LANG_LABELS } from "@/lib/constants";
import { categoryOfExamSys } from "@/lib/course";
import { api as req } from "@/lib/client";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
import { AssignBlock } from "@/components/teacher/assign-block";
import { ArchiveTab } from "@/components/teacher/archive-tab";
import { ChangePasswordButton } from "@/components/change-password";
import { ChangeUsernameButton } from "@/components/change-username";
import LearningAnalytics from "@/components/learning-analytics";
import { GeneratedPaper } from "@/components/teacher/generated-paper";
import { ScheduleImport } from "@/components/teacher/schedule-import";
import { normalizeAnswer } from "@/lib/answers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const TYPE_LABEL: Record<string, string> = {
  choice: "单选",
  multi: "多选",
  judge: "判断",
  program: "编程",
};

function token() {
  try {
    return JSON.parse(localStorage.getItem("oj_teacher") || "{}").token || "";
  } catch {
    return "";
  }
}
async function tapi<T = any>(url: string, options: RequestInit = {}) {
  return req<T>(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-teacher-token": token(),
      ...(options.headers || {}),
    },
  });
}

/** 全站导航栏「AI 出题中」提示条：出题任务在途时在顶部显示，点击回出题页。 */
function GenRunningBanner({ onJump }: { onJump: () => void }) {
  const [running, setRunning] = useState(false);
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    let timer: any = null;
    async function poll() {
      const r = await tapi<{ ok: boolean; count?: number }>("/api/teacher/generate/status");
      if (alive && r.ok && (r.count ?? 0) > 0) {
        setRunning(true);
        setCount(r.count ?? 0);
      } else if (alive) {
        setRunning(false);
      }
    }
    poll();
    timer = setInterval(poll, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  if (!running) return null;
  return (
    <div className="fixed top-0 left-0 right-0 z-50 bg-primary/95 text-primary-foreground px-4 py-2 flex items-center justify-between shadow-lg animate-slide-down">
      <span className="text-sm font-medium">AI 正在出题中… 已完成 {count} 题</span>
      <Button variant="ghost" size="sm" onClick={onJump} className="text-primary-foreground hover:bg-primary-foreground/10">
        查看进度
      </Button>
    </div>
  );
}

export default function TeacherPage() {
  const router = useRouter();
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("oj_teacher")) {
      router.replace("/teacher/login");
    } else {
      setAuthed(true);
    }
  }, [router]);

  if (!authed) return null;

  return (
    <div className="min-h-screen bg-background">
      <GenRunningBanner onJump={() => { /* 跳转到出题页 */ }} />
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur border-b border-border">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BrandLogo size={34} />
            <span className="font-bold text-foreground">{BRAND_NAME} · 教师工作台</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <ChangeUsernameButton
              endpoint="/api/teacher/username"
              tokenHeader="x-teacher-token"
              tokenCacheKey="oj_teacher"
              label="修改用户名"
              accent="#ff7a45"
              className="font-medium text-muted-foreground hover:text-foreground"
            />
            <ChangePasswordButton
              endpoint="/api/teacher/password"
              tokenHeader="x-teacher-token"
              tokenCacheKey="oj_teacher"
              label="修改密码"
              accent="#ff7a45"
              className="font-medium text-muted-foreground hover:text-foreground"
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                localStorage.removeItem("oj_teacher");
                router.push("/teacher/login");
              }}
              className="text-muted-foreground hover:text-foreground"
            >
              退出
            </Button>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 py-6">
        <Tabs defaultValue="classes" className="space-y-6">
          <TabsList className="grid w-full grid-cols-7 overflow-x-auto pb-2">
            <TabsTrigger value="classes">班级管理</TabsTrigger>
            <TabsTrigger value="questions">题库管理</TabsTrigger>
            <TabsTrigger value="generate">AI 出题</TabsTrigger>
            <TabsTrigger value="assign">布置作业</TabsTrigger>
            <TabsTrigger value="archive">教学记录</TabsTrigger>
            <TabsTrigger value="analytics">学情分析</TabsTrigger>
            <TabsTrigger value="exam">考试管理</TabsTrigger>
          </TabsList>

          <TabsContent value="classes">
            <ClassTab />
          </TabsContent>
          <TabsContent value="questions">
            <QuestionTab />
          </TabsContent>
          <TabsContent value="generate">
            <GeneratedPaper questions={[]} classes={[]} knowledgePoint="综合练习" />
          </TabsContent>
          <TabsContent value="assign">
            <AssignBlock clsId={1} onChanged={() => {}} />
          </TabsContent>
          <TabsContent value="archive">
            <ArchiveTab />
          </TabsContent>
          <TabsContent value="analytics">
            <LearningAnalytics classId={null} />
          </TabsContent>
          <TabsContent value="exam">
            <ExamTab />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

/* ========================= 班级管理 Tab ========================= */
function ClassTab() {
  const router = useRouter();
  const [classes, setClasses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [cName, setCName] = useState("");
  const [cDesc, setCDesc] = useState("");
  const [cCode, setCCode] = useState("");
  const [formError, setFormError] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const r = await tapi<{ ok: boolean; classes?: any[]; error?: string }>("/api/teacher/classes");
      if (r.ok) setClasses(r.classes || []);
      else setError(r.error || "加载失败");
    } catch (e: any) {
      setError(e?.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  async function createClass() {
    setFormError("");
    if (!cName.trim() || !cCode.trim()) {
      setFormError("请填写班级名称和班级码");
      return;
    }
    try {
      const r = await tapi<{ ok: boolean; class?: any; error?: string }>(
        "/api/teacher/classes",
        { method: "POST", body: JSON.stringify({ name: cName.trim(), code: cCode.trim(), description: cDesc.trim() }) }
      );
      if (r.ok) {
        setShowCreate(false);
        setCName(""); setCDesc(""); setCCode("");
        load();
      } else {
        setFormError(r.error || "创建失败");
      }
    } catch (e: any) {
      setFormError(e?.message || "创建失败");
    }
  }

  async function deleteClass(id: number) {
    if (!window.confirm("确定删除该班级？学生、作业、提交记录将一并删除，不可恢复。")) return;
    try {
      const r = await tapi<{ ok: boolean; error?: string }>(`/api/teacher/classes/${id}`, { method: "DELETE" });
      if (r.ok) load();
      else window.alert(r.error || "删除失败");
    } catch (e: any) {
      window.alert(e?.message || "删除失败");
    }
  }

  if (loading) return <div className="py-20 text-center text-muted-foreground">加载中…</div>;
  if (error) return <div className="py-20 text-center text-destructive" onClick={load}>🌧️ {error}（点击重试）</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-foreground">班级管理</h1>
        <Button onClick={() => setShowCreate(true)} className="bg-primary text-primary-foreground hover:bg-primary/90">
          ＋ 创建班级
        </Button>
      </div>

      {showCreate && (
        <Card className="rounded-2xl border-border">
          <CardHeader>
            <CardTitle className="text-lg">创建班级</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="class-name">班级名称 *</Label>
                <Input id="class-name" value={cName} onChange={(e) => setCName(e.target.value)} placeholder="例如：2024秋季Python入门班" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="class-code">班级码 (6位数字) *</Label>
                <Input id="class-code" type="tel" inputMode="numeric" maxLength={6} value={cCode} onChange={(e) => setCCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="例如：481209" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="class-desc">班级描述</Label>
              <Input id="class-desc" value={cDesc} onChange={(e) => setCDesc(e.target.value)} placeholder="选填：教学计划、备注等" />
            </div>
            {formError && <p className="text-sm text-destructive">{formError}</p>}
            <div className="flex gap-2">
              <Button onClick={createClass} className="bg-primary text-primary-foreground hover:bg-primary/90">确认创建</Button>
              <Button variant="outline" onClick={() => setShowCreate(false)}>取消</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="rounded-2xl border-border">
        <CardContent className="p-0">
          {classes.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">暂无班级，点击上方「创建班级」开始</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-border">
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">班级名称</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">班级码</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">学生数</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">题目数</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">作业数</TableHead>
                    <TableHead className="px-4 py-3 text-right font-semibold text-muted-foreground">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {classes.map((c) => (
                    <TableRow key={c.id} className="border-b border-border/50 hover:bg-muted/50">
                      <TableCell className="px-4 py-3 font-medium text-foreground">{c.name}</TableCell>
                      <TableCell className="px-4 py-3 font-mono text-primary">{c.code}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{c.studentCount ?? 0}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{c.questionCount ?? 0}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{c.assignmentCount ?? 0}</TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button variant="ghost" size="sm" onClick={() => router.push(`/teacher/classes/${c.id}`)}>
                            管理学生
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => router.push(`/teacher/classes/${c.id}/questions`)}>
                            题目管理
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => router.push(`/teacher/classes/${c.id}/assignments`)}>
                            作业管理
                          </Button>
                          <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => deleteClass(c.id)}>
                            删除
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
    </div>
  );
}

/* ========================= 题库管理 Tab ========================= */
function QuestionTab() {
  const router = useRouter();
  const [questions, setQuestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterType, setFilterType] = useState("");
  const [filterDiff, setFilterDiff] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  const load = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) });
      if (filterType) params.set("type", filterType);
      if (filterDiff) params.set("difficulty", filterDiff);
      if (search) params.set("search", search);
      const r = await tapi<{ ok: boolean; questions?: any[]; total?: number; error?: string }>(`/api/teacher/questions?${params}`);
      if (r.ok) {
        setQuestions(r.questions || []);
      } else {
        setError(r.error || "加载失败");
      }
    } catch (e: any) {
      setError(e?.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [page, filterType, filterDiff, search]);

  const filtered = questions;

  if (loading) return <div className="py-20 text-center text-muted-foreground">加载中…</div>;
  if (error) return <div className="py-20 text-center text-destructive" onClick={load}>🌧️ {error}（点击重试）</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-2xl font-extrabold text-foreground">题库管理</h1>
        <div className="flex-1 max-w-md">
          <Input placeholder="搜索题目标题、知识点…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="text-sm" />
        </div>
        <Select value={filterType} onValueChange={(v) => { setFilterType(v); setPage(1); }}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="题目类型" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">全部类型</SelectItem>
            <SelectItem value="choice">单选</SelectItem>
            <SelectItem value="multi">多选</SelectItem>
            <SelectItem value="judge">判断</SelectItem>
            <SelectItem value="program">编程</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterDiff} onValueChange={(v) => { setFilterDiff(v); setPage(1); }}>
          <SelectTrigger className="w-[140px]"><SelectValue placeholder="难度" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">全部难度</SelectItem>
            {[1,2,3,4,5].map(d => <SelectItem key={d} value={String(d)}>★{d}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <Card className="rounded-2xl border-border">
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">暂无题目</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-border">
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">题目</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">类型</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">难度</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">语言</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">知识点</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">提交/正确</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">正确率</TableHead>
                    <TableHead className="px-4 py-3 text-right font-semibold text-muted-foreground">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((q) => (
                    <TableRow key={q.id} className="border-b border-border/50 hover:bg-muted/50">
                      <TableCell className="px-4 py-3 max-w-xs truncate font-medium text-foreground">{q.title}</TableCell>
                      <TableCell className="px-4 py-3"><Badge variant="secondary">{TYPE_LABEL[q.type] || q.type}</Badge></TableCell>
                      <TableCell className="px-4 py-3 text-amber-500">{"★".repeat(Math.max(0, Math.min(5, q.difficulty))) || "—"}</TableCell>
                      <TableCell className="px-4 py-3"><Badge variant="outline">{q.language}</Badge></TableCell>
                      <TableCell className="px-4 py-3 max-w-xs truncate text-muted-foreground">{q.knowledge_point || "—"}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{q.submitCount ?? 0} / {q.correctCount ?? 0}</TableCell>
                      <TableCell className="px-4 py-3">
                        <Badge className={q.overallAccuracy >= 60 ? "bg-green-50 text-green-700" : q.overallAccuracy > 0 ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-500"}>
                          {q.submitCount ? `${q.overallAccuracy}%` : "未做"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => router.push(`/teacher/questions/${q.id}`)}>编辑</Button>
                        <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={async () => { if (window.confirm("确定删除？")) { const r = await tapi(`/api/teacher/questions/${q.id}`, { method: "DELETE" }); if (r.ok) load(); else window.alert(r.error || "删除失败"); } }}>删除</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {filtered.length >= PAGE_SIZE && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}>上一页</Button>
          <span className="text-sm text-muted-foreground">第 {page} 页</span>
          <Button variant="outline" size="sm" onClick={() => setPage(p => p + 1)}>下一页</Button>
        </div>
      )}
    </div>
  );
}

/* ========================= 考试管理 Tab ========================= */
function ExamTab() {
  const router = useRouter();
  const [exams, setExams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const r = await tapi<{ ok: boolean; exams?: any[]; error?: string }>("/api/teacher/exams");
      if (r.ok) setExams(r.exams || []);
      else setError(r.error || "加载失败");
    } catch (e: any) {
      setError(e?.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  async function deleteExam(id: number) {
    if (!window.confirm("确定删除该考试？关联记录将一并删除，不可恢复。")) return;
    try {
      const r = await tapi<{ ok: boolean; error?: string }>(`/api/teacher/exams/${id}`, { method: "DELETE" });
      if (r.ok) load();
      else window.alert(r.error || "删除失败");
    } catch (e: any) {
      window.alert(e?.message || "删除失败");
    }
  }

  if (loading) return <div className="py-20 text-center text-muted-foreground">加载中…</div>;
  if (error) return <div className="py-20 text-center text-destructive" onClick={load}>🌧️ {error}（点击重试）</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-foreground">考试管理</h1>
        <Button onClick={() => router.push("/teacher/exams/new")} className="bg-primary text-primary-foreground hover:bg-primary/90">＋ 创建考试</Button>
      </div>

      <Card className="rounded-2xl border-border">
        <CardContent className="p-0">
          {exams.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">暂无考试，点击上方「创建考试」开始</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-border">
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">考试名称</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">班级</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">题目数</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">开始时间</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">结束时间</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">状态</TableHead>
                    <TableHead className="px-4 py-3 text-right font-semibold text-muted-foreground">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exams.map((e) => (
                    <TableRow key={e.id} className="border-b border-border/50 hover:bg-muted/50">
                      <TableCell className="px-4 py-3 font-medium text-foreground">{e.name}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{e.className}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{e.questionCount}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{e.startTime ? new Date(e.startTime).toLocaleString() : "—"}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{e.endTime ? new Date(e.endTime).toLocaleString() : "—"}</TableCell>
                      <TableCell className="px-4 py-3">
                        <Badge className={e.status === "running" ? "bg-emerald-50 text-emerald-700" : e.status === "ended" ? "bg-gray-100 text-gray-600" : "bg-blue-50 text-blue-700"}>
                          {e.status === "running" ? "进行中" : e.status === "ended" ? "已结束" : "未开始"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => router.push(`/teacher/exams/${e.id}`)}>查看详情</Button>
                        <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => deleteExam(e.id)}>删除</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}