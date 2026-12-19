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
function clearToken() {
  try {
    localStorage.removeItem("oj_teacher");
  } catch {}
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
      try {
        const r = await tapi<{ ok: boolean; count?: number }>("/api/teacher/generate/status");
        if (alive && r.ok && (r.count ?? 0) > 0) {
          setRunning(true);
          setCount(r.count ?? 0);
        } else if (alive) {
          setRunning(false);
        }
      } catch {
        // silently ignore polling errors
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
          <div className="-mx-4 mb-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <TabsList className="flex w-max flex-row flex-nowrap gap-1.5 bg-transparent p-0">
              <TabsTrigger value="classes" className="shrink-0 whitespace-nowrap rounded-xl data-[state=active]:bg-orange-500 data-[state=active]:text-white data-[state=inactive]:bg-white data-[state=inactive]:text-gray-700">班级管理</TabsTrigger>
              <TabsTrigger value="questions" className="shrink-0 whitespace-nowrap rounded-xl data-[state=active]:bg-orange-500 data-[state=active]:text-white data-[state=inactive]:bg-white data-[state=inactive]:text-gray-700">题库管理</TabsTrigger>
              <TabsTrigger value="generate" className="shrink-0 whitespace-nowrap rounded-xl data-[state=active]:bg-orange-500 data-[state=active]:text-white data-[state=inactive]:bg-white data-[state=inactive]:text-gray-700">AI 出题</TabsTrigger>
              <TabsTrigger value="assign" className="shrink-0 whitespace-nowrap rounded-xl data-[state=active]:bg-orange-500 data-[state=active]:text-white data-[state=inactive]:bg-white data-[state=inactive]:text-gray-700">布置作业</TabsTrigger>
              <TabsTrigger value="archive" className="shrink-0 whitespace-nowrap rounded-xl data-[state=active]:bg-orange-500 data-[state=active]:text-white data-[state=inactive]:bg-white data-[state=inactive]:text-gray-700">教学记录</TabsTrigger>
              <TabsTrigger value="analytics" className="shrink-0 whitespace-nowrap rounded-xl data-[state=active]:bg-orange-500 data-[state=active]:text-white data-[state=inactive]:bg-white data-[state=inactive]:text-gray-700">学情分析</TabsTrigger>
              <TabsTrigger value="exam" className="shrink-0 whitespace-nowrap rounded-xl data-[state=active]:bg-orange-500 data-[state=active]:text-white data-[state=inactive]:bg-white data-[state=inactive]:text-gray-700">试卷管理</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="classes">
            <ClassTab />
          </TabsContent>
          <TabsContent value="questions">
            <QuestionTab />
          </TabsContent>
          <TabsContent value="generate">
            <GenTab />
          </TabsContent>
          <TabsContent value="assign">
            <AssignTab />
          </TabsContent>
          <TabsContent value="archive">
            <ArchiveTab />
          </TabsContent>
          <TabsContent value="analytics">
            <AnalyticsTab />
          </TabsContent>
          <TabsContent value="exam">
            <ExamTab />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

/* ========================= 数据统计 Tab ========================= */
function AnalyticsTab() {
  const [classes, setClasses] = useState<any[]>([]);
  const [selCls, setSelCls] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const r = await tapi<{ ok: boolean; classes: any[] }>("/api/teacher/classes");
        if (r.ok && r.classes.length > 0) {
          setClasses(r.classes);
          setSelCls(r.classes[0].id);
        }
      } catch {}
    })();
  }, []);

  return (
    <div>
      {classes.length > 1 && (
        <div className="flex items-center gap-2 px-4 py-2 border-b border-slate-100 overflow-x-auto">
          <span className="text-sm text-slate-500 shrink-0">选择班级：</span>
          {classes.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelCls(c.id)}
              className={`px-3 py-1 rounded-full text-sm whitespace-nowrap transition-colors ${
                selCls === c.id ? "bg-orange-500 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      <LearningAnalytics classId={selCls} />
    </div>
  );
}

/* ========================= 布置作业 Tab ========================= */
function AssignTab() {
  const [classes, setClasses] = useState<any[]>([]);
  const [selCls, setSelCls] = useState<number>(0);
  const [showCalendar, setShowCalendar] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await tapi<{ ok: boolean; classes: any[] }>("/api/teacher/classes");
        if (r.ok && r.classes.length > 0) {
          setClasses(r.classes);
          setSelCls(r.classes[0].id);
        }
      } catch {}
    })();
  }, []);

  if (selCls === 0) {
    return <div className="p-6 text-center text-slate-500">请先创建班级后再布置作业</div>;
  }
  return (
    <div>
      <div className="flex items-center gap-2 px-4 py-2 border-b border-slate-100 overflow-x-auto">
        {classes.length > 1 && (
          <>
            <span className="text-sm text-slate-500 shrink-0">选择班级：</span>
            {classes.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelCls(c.id)}
                className={`px-3 py-1 rounded-full text-sm whitespace-nowrap transition-colors ${
                  selCls === c.id ? "bg-orange-500 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {c.name}
              </button>
            ))}
          </>
        )}
        <div className="flex-1" />
        <Button
          variant={showCalendar ? "default" : "outline"}
          size="sm"
          onClick={() => setShowCalendar(!showCalendar)}
          className="shrink-0"
        >
          {showCalendar ? "返回列表" : "日历视图"}
        </Button>
      </div>
      {showCalendar && <ScheduleCalendar classId={selCls} />}
      <AssignBlock clsId={selCls} onChanged={() => {}} />
      <div className="mt-6">
        <ScheduleImport onImported={() => {}} />
      </div>
    </div>
  );
}

/* ========================= 课表日历视图 ========================= */
function ScheduleCalendar({ classId }: { classId: number }) {
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [monthOffset, setMonthOffset] = useState(0);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const r = await tapi<{ ok: boolean; assignments?: any[] }>(`/api/teacher/assignments?classId=${classId}`);
        if (r.ok) setTasks(r.assignments || []);
      } catch {}
      setLoading(false);
    })();
  }, [classId]);

  const now = new Date();
  const viewDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startWeekday = (firstDay.getDay() + 6) % 7;
  const daysInMonth = lastDay.getDate();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const cells: (number | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const tasksByDate = new Map<string, any[]>();
  for (const t of tasks) {
    if (!t.publishAt && !t.publish_at) continue;
    const dateStr = t.publishAt || t.publish_at;
    const d = new Date(dateStr);
    if (d.getFullYear() === year && d.getMonth() === month) {
      const key = String(d.getDate());
      const arr = tasksByDate.get(key) || [];
      arr.push(t);
      tasksByDate.set(key, arr);
    }
  }

  if (loading) return <div className="p-6 text-center text-slate-400">加载中…</div>;

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <button onClick={() => setMonthOffset(m => m - 1)} className="rounded-lg px-3 py-1 text-sm font-bold text-slate-600 hover:bg-slate-100">← 上月</button>
        <span className="font-bold text-slate-800">{year} 年 {month + 1} 月</span>
        <button onClick={() => setMonthOffset(m => m + 1)} className="rounded-lg px-3 py-1 text-sm font-bold text-slate-600 hover:bg-slate-100">下月 →</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {["一", "二", "三", "四", "五", "六", "日"].map(d => (
          <div key={d} className="py-1 text-xs font-bold text-slate-400">{d}</div>
        ))}
        {cells.map((day, i) => {
          if (day === null) return <div key={i} />;
          const cellDate = new Date(year, month, day);
          cellDate.setHours(0, 0, 0, 0);
          const isToday = cellDate.getTime() === today.getTime();
          const dayTasks = tasksByDate.get(String(day)) || [];
          return (
            <div
              key={i}
              className={`min-h-[70px] rounded-lg border p-1 text-left ${
                isToday ? "border-orange-300 bg-orange-50" : "border-slate-100 bg-white"
              }`}
            >
              <span className={`text-xs font-bold ${isToday ? "text-orange-600" : "text-slate-400"}`}>{day}</span>
              {dayTasks.map((t, j) => (
                <div key={j} className="mt-0.5 truncate rounded bg-orange-100 px-1 py-0.5 text-[10px] text-orange-700" title={t.title}>
                  {t.title}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      {tasks.length === 0 && <p className="mt-3 text-center text-xs text-slate-400">本月暂无定时发布的任务</p>}
    </div>
  );
}

/* ========================= AI 出题 Tab ========================= */
function GenTab() {
  const [form, setForm] = useState({
    knowledgePoint: "顺序结构",
    difficulty: 1,
    language: "cpp",
    type: "choice",
    examSys: "none",
    examLevel: 1,
    style: "story" as "story" | "luogu",
    lessonText: "",
    description: "",
  });
  const [counts, setCounts] = useState<Record<string, number>>({ choice: 15, multi: 10, judge: 10, program: 2 });
  const [classList, setClassList] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const [lessonFileName, setLessonFileName] = useState("");
  const [uploadErr, setUploadErr] = useState("");
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    tapi("/api/teacher/classes").then((d) => setClassList(d.classes || []));
  }, []);

  // 上传并解析教案/课件 → 文本填入 form.lessonText
  async function uploadLesson(file: File) {
    setUploading(true);
    setUploadErr("");
    setLessonFileName("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const resp = await fetch("/api/teacher/lesson-upload", {
        method: "POST",
        headers: { "x-teacher-token": token() },
        body: fd,
      });
      const j = await resp.json().catch(() => null);
      if (!resp.ok || !j?.ok) {
        setUploadErr(j?.error || "教案解析失败，请稍后再试");
        return;
      }
      setForm((f) => ({ ...f, lessonText: j.text || "" }));
      setLessonFileName(j.fileName || file.name);
    } catch (e: any) {
      setUploadErr(e?.message || "网络异常，上传失败");
    } finally {
      setUploading(false);
    }
  }
  const [status, setStatus] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [logs, setLogs] = useState<{ level: string; text: string }[]>([]);
  const logRef = React.useRef<HTMLDivElement>(null);
  const jobIdRef = React.useRef<number | null>(null);
  const [jobState, setJobState] = useState<{
    running: boolean;
    status: string;
    insertedCount: number;
    jobId: number | null;
  }>({ running: false, status: "none", insertedCount: 0, jobId: null });

  useEffect(() => {
    tapi("/api/teacher/llm-status").then((d) => setStatus(d));
  }, []);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [logs]);

  function parseLog(raw: string | null | undefined): { level: string; text: string }[] {
    return (raw || "")
      .split("\n")
      .filter(Boolean)
      .map((line) => ({
        level: line.includes("✅") ? "ok" : line.includes("❌") ? "fail" : "info",
        text: line,
      }));
  }

  const poll = React.useCallback(
    async (jobId?: number | null) => {
      const q = jobId ? `?jobId=${jobId}` : "";
      const d = await tapi(`/api/teacher/generate/status${q}`);
      const job = d?.job;
      if (!job) {
        setJobState({ running: false, status: "none", insertedCount: 0, jobId: null });
        setRunning(false);
        return false;
      }
      jobIdRef.current = job.id;
      const isRunning = !!d?.running || job.status === "running";
      setJobState({
        running: isRunning,
        status: job.status,
        insertedCount: job.insertedCount || 0,
        jobId: job.id,
      });
      setLogs(parseLog(job.log));
      setRunning(isRunning);
      if (!isRunning) {
        setResult(
          job.status === "done"
            ? {
                ok: true,
                inserted: job.inserted || [],
                failures: job.failures || [],
                insertedCount: job.insertedCount || 0,
                failureCount: job.failureCount || 0,
              }
            : { ok: false, error: job.error || "出题任务失败，请重试" },
        );
      }
      return isRunning;
    },
    [],
  );

  useEffect(() => {
    let alive = true;
    let timer: any = null;
    (async () => {
      const isRunning = await poll();
      if (isRunning && alive) {
        timer = setInterval(async () => {
          const still = await poll(jobIdRef.current);
          if (!still && alive) clearInterval(timer);
        }, 2000);
      }
    })();
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, [poll]);

  const isContest = categoryOfExamSys(form.examSys) === "contest";

  async function generate() {
    setRunning(true);
    setResult(null);
    setLogs([{ level: "info", text: "🚀 开始出题，验题流水线启动…" }]);
    try {
      const batchCounts = form.type === "all"
        ? counts
        : { [form.type]: counts[form.type as keyof typeof counts] };
      const total = Object.values(batchCounts).reduce((sum, value) => sum + (value || 0), 0);
      if (total < 1 || total > 40) {
        setResult({ ok: false, error: "本次题量需在 1～40 道之间，单类最多 20 道" });
        setRunning(false);
        return;
      }
      const resp = await fetch("/api/teacher/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-teacher-token": token() },
        body: JSON.stringify({
          ...form,
          type: form.type,
          batchCounts,
          examLevel: isContest ? undefined : form.examLevel,
        }),
      });
      const j = await resp.json().catch(() => null);
      if (!resp.ok || !j?.jobId) {
        setResult({ ok: false, error: j?.error || "出题请求失败，请稍后重试" });
        setRunning(false);
        return;
      }
      jobIdRef.current = j.jobId;
      setJobState((s) => ({ ...s, running: true, status: "running", jobId: j.jobId }));
      let timer: any = setInterval(async () => {
        const still = await poll(jobIdRef.current);
        if (!still) clearInterval(timer);
      }, 2000);
      poll(jobIdRef.current);
    } catch (e: any) {
      setResult({ ok: false, error: "网络开小差啦，请稍后重试" });
      setRunning(false);
    }
  }

  useEffect(() => {
    if (running) jobIdRef.current && poll(jobIdRef.current);
  }, [running, poll]);

  const logColor: Record<string, string> = {
    info: "text-slate-600",
    ok: "text-emerald-600 font-bold",
    fail: "text-rose-500 font-bold",
    done: "text-slate-800 font-black",
  };

  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-black text-slate-800">🤖 AI 出题引擎</h3>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500">
            {status === null
              ? "检测中…"
              : status.available === false
                ? "AI 不可用"
                : `${status.mode === "openai-compat" ? "已配置 LLM" : "平台默认模型"} · ${status.model}`}
          </span>
        </div>

        {status && status.available === false && (
          <div className="mb-4 rounded-xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600">
            ⚠️ AI 助手当前不可用（{status.billingIssue ? "欠费或额度已用完" : "未配置或无法连接"}），请
            {status.billingIssue ? "充值或" : ""}联系管理员检查 AI 配置后再出题。
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">知识点</label>
            <input
              value={form.knowledgePoint}
              onChange={(e) => setForm({ ...form, knowledgePoint: e.target.value })}
              placeholder="如：循环结构"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">难度</label>
            <select
              value={form.difficulty}
              onChange={(e) => setForm({ ...form, difficulty: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {[1, 2, 3, 4, 5].map((d) => (
                <option key={d} value={d}>
                  {DIFF_LABELS[d]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">语言</label>
            <select
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="cpp">C++</option>
              <option value="python">Python</option>
              <option value="both">C++ / Python</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">题型</label>
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="all">混合题型 · 分别设置题量</option>
              <option value="choice">单选题</option>
              <option value="multi">多选题</option>
              <option value="judge">判断题</option>
              <option value="program">编程题</option>
            </select>
          </div>
        </div>
        <div className="mt-3 rounded-xl bg-orange-50/70 p-3">
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-bold text-slate-600">自定义题目数量</label>
            <span className="text-xs text-slate-500">客观题每种 0～20 道，编程题最多 10 道，合计最多 40 道</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(["choice", "multi", "judge", "program"] as const).map((type) => {
              const enabled = form.type === "all" || form.type === type;
              return <label key={type} className={enabled ? "text-xs font-semibold text-slate-600" : "text-xs text-slate-400"}>
                {TYPE_LABEL[type]}
                <input type="number" min={form.type === "all" ? 0 : 1} max={type === "program" ? 10 : 20} disabled={!enabled} value={counts[type]}
                  onChange={(e) => setCounts((old) => ({ ...old, [type]: Math.min(type === "program" ? 10 : 20, Math.max(0, Number(e.target.value))) }))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-400" />
              </label>;
            })}
          </div>
          <p className="mt-2 text-xs leading-5 text-slate-500">生成并通过验证的题目可勾选后组成一套试卷，立即发布或定时发布；题目仍保留在题库中供下次复用。</p>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">
              对标体系（可选）
            </label>
            <select
              value={form.examSys}
              onChange={(e) => setForm({ ...form, examSys: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="none">不对标（常规课 · 通用难度）</option>
              <optgroup label="考级 · 集训">
                <option value="gesp-cpp">GESP-C++（CCF）</option>
                <option value="gesp-python">GESP-Python（CCF）</option>
                <option value="cle-cpp">CLE-C++（电子学会）</option>
                <option value="cle-py">CLE-Python（电子学会）</option>
              </optgroup>
              <optgroup label="比赛 · 竞赛集训">
                <option value="csp-j">CSP-J 入门组</option>
                <option value="csp-s">CSP-S 提高组</option>
                <option value="noip">NOIP 信息学奥赛</option>
                <option value="lanqiao">蓝桥杯青少组</option>
              </optgroup>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">级别</label>
            <select
              value={isContest ? 0 : form.examLevel}
              onChange={(e) => setForm({ ...form, examLevel: Number(e.target.value) })}
              disabled={isContest}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-60"
            >
              {isContest ? (
                <option value={0}>不适用（比赛无级别）</option>
              ) : (
                (() => {
                  const max = form.examSys === "cle-cpp" ? 10 : form.examSys === "cle-py" ? 6 : 8;
                  return Array.from({ length: max }, (_, i) => i + 1).map((lv) => (
                    <option key={lv} value={lv}>
                      {lv} 级
                    </option>
                  ));
                })()
              )}
            </select>
          </div>
        </div>
        {/* 出题风格 */}
        <div className="mt-4">
          <label className="block text-xs font-bold text-slate-500 mb-2">出题风格</label>
          <div className="inline-flex flex-wrap gap-1 rounded-full bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setForm({ ...form, style: "story" })}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                form.style === "story" ? "bg-orange-500 text-white shadow" : "text-slate-600 hover:bg-white"
              }`}
            >
              🎨 故事化（情境有趣）
            </button>
            <button
              type="button"
              onClick={() => setForm({ ...form, style: "luogu" })}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                form.style === "luogu" ? "bg-blue-600 text-white shadow" : "text-slate-600 hover:bg-white"
              }`}
            >
              🏆 洛谷风格（竞赛题）
            </button>
          </div>
          {form.style === "luogu" && (
            <div className="mt-2 text-xs leading-relaxed text-slate-400">
              仿洛谷竞赛题感：题干简洁严谨，编程题分节呈现（题目描述 / 输入输出 / 数据范围）。题目为 AI 原创，仅借鉴题型风格与严谨表达，不复制洛谷真题。
            </div>
          )}
        </div>
        {/* 教案/课件上传 + 教学描述 */}
        <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-3">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500">
              📄 教案 / 课件（可选，上传后据当堂课内容出题）
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadLesson(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="rounded-full bg-sky-500 px-3 py-1 text-xs font-bold text-white hover:bg-sky-600 disabled:opacity-50"
            >
              {uploading ? "解析中…" : "选择文件"}
            </button>
            {lessonFileName && (
              <span className="text-xs font-bold text-emerald-600">✓ {lessonFileName}</span>
            )}
            {form.lessonText && (
              <button
                type="button"
                onClick={() => {
                  setForm({ ...form, lessonText: "" });
                  setLessonFileName("");
                }}
                className="text-xs text-slate-400 underline hover:text-slate-600"
              >
                清除
              </button>
            )}
          </div>
          <p className="mb-2 text-[11px] text-slate-400">
            支持 PDF / Word(doc,docx) / PPT(ppt,pptx) / TXT / MD，≤20MB；解析出文字后可在下方编辑。
          </p>
          {uploadErr && <p className="mb-2 text-xs font-bold text-rose-500">{uploadErr}</p>}
          {form.lessonText && (
            <textarea
              value={form.lessonText}
              onChange={(e) => setForm({ ...form, lessonText: e.target.value })}
              rows={5}
              className="mb-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs"
              placeholder="教案解析文本（可编辑）"
            />
          )}
          <label className="mb-1 block text-xs font-bold text-slate-500">📝 教学描述（可选）</label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            rows={2}
            placeholder="如：本堂课讲了 for 循环打印图形，出几道由易到难的打印三角形/矩形题"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          />
        </div>
        <p className="mt-3 flex items-center justify-between text-xs text-slate-400">
          <span>出题会经过：结构校验 → 沙箱实跑 → 难度超纲检测，全部通过才入库。</span>
          <span>耗时约 1~3 分钟</span>
        </p>
        <button
          onClick={generate}
          disabled={running || (status !== null && status.available === false)}
          className="mt-3 w-full rounded-xl bg-slate-900 py-3 font-black text-white hover:opacity-90 disabled:opacity-50"
        >
          {running ? "🤖 正在生成并验证，请稍候…" : "🚀 开始智能出题"}
        </button>
      </div>

      {/* 实时验题日志 */}
      {(running || logs.length > 0) && (
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-black text-slate-800">📜 验题实时日志</h3>
            {running && (
              <span className="flex items-center gap-1 text-xs text-slate-400">
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                验题中
              </span>
            )}
          </div>
          <div
            ref={logRef}
            className="max-h-72 overflow-y-auto rounded-xl bg-slate-900 p-4 font-mono text-xs leading-6"
          >
            {logs.map((l, i) => (
              <div
                key={i}
                className={
                  l.level === "ok"
                    ? "text-emerald-400"
                    : l.level === "fail"
                      ? "text-rose-400"
                      : l.level === "done"
                        ? "text-amber-300 font-bold"
                        : "text-slate-300"
                }
              >
                {l.text}
              </div>
            ))}
            {running && (
              <div className="mt-1 animate-pulse text-slate-500">▍</div>
            )}
          </div>
          <p className={`mt-2 text-xs ${logColor}`}>
            ✓ 绿色 = 通过入库　✗ 红色 = 被打回重生　可在此看到每道题的真实验题进度
          </p>
        </div>
      )}

      {result && !result.ok && (
        <div className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-600">
          {result.error}
        </div>
      )}
      {result?.ok && (
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <p className="font-black text-emerald-600">
            ✅ 成功入库 {result.insertedCount} 道题
            {result.failureCount > 0 && (
              <span className="ml-2 text-rose-500">，{result.failureCount} 道验证未通过</span>
            )}
          </p>
          <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto text-xs text-slate-500">
            {result.inserted.map((q: any, i: number) => (
              <li key={i} className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">#{q.id || i + 1}</span>
                <span className="rounded bg-blue-100 px-1.5 py-0.5 font-bold text-blue-600">
                  {TYPE_LABEL[q.type]}
                </span>
                <span>{q.title}</span>
                <span className="text-slate-400">· 难度{q.difficulty ?? "?"}</span>
                {q.exam_ref && (
                  <span className="rounded-full bg-amber-50 px-1.5 py-0.5 font-bold text-amber-600">
                    {q.exam_ref}
                  </span>
                )}
              </li>
            ))}
            {result.failures.map((f: any, i: number) => (
              <li key={`f${i}`} className="text-rose-500">
                ❌ [{TYPE_LABEL[f.type]}] {f.title || "(无标题)"} — {f.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      {result?.ok && Array.isArray(result.inserted) && result.inserted.length > 0 && (
        <GeneratedPaper questions={result.inserted} classes={classList} knowledgePoint={form.knowledgePoint} />
      )}
    </section>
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
  const [codeMode, setCodeMode] = useState<"random" | "custom">("random");
  const [formError, setFormError] = useState("");

  // 学员管理（内嵌，不跳转页面）
  const [manageClass, setManageClass] = useState<any>(null);
  const [stuList, setStuList] = useState<any[]>([]);
  const [stuLoading, setStuLoading] = useState(false);
  const [stuMsg, setStuMsg] = useState("");
  const [newStuNames, setNewStuNames] = useState("");
  const [addingStu, setAddingStu] = useState(false);

  const loadStudents = async (classId: number) => {
    setStuLoading(true);
    try {
      const r = await tapi<{ ok: boolean; students?: any[]; error?: string }>(`/api/teacher/students?classId=${classId}`);
      if (r.ok) setStuList(r.students || []);
      else setStuMsg(r.error || "加载学生失败");
    } catch (e: any) {
      if (e?.message === "unauthorized") { clearToken(); router.replace("/teacher/login"); return; }
      setStuMsg(e?.message || "加载学生失败");
    } finally {
      setStuLoading(false);
    }
  };

  const openManage = (c: any) => {
    setManageClass(c);
    setStuMsg("");
    setNewStuNames("");
    setStuList([]);
    loadStudents(c.id);
  };

  const addStudents = async () => {
    if (!manageClass) return;
    if (!newStuNames.trim()) { setStuMsg("请输入学生姓名，每行一个"); return; }
    // 解析为结构化 rows，避免后端按逗号拆分 names 时把「姓名,密码」的密码误当成新学生
    const rows = newStuNames
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const m = line.match(/^([^,，]+)[,，](.+)$/);
        if (m) return { name: m[1].trim(), password: m[2].trim() };
        return { name: line };
      })
      .filter((r) => r.name);
    if (rows.length === 0) { setStuMsg("请输入学生姓名，每行一个"); setAddingStu(false); return; }
    setAddingStu(true);
    setStuMsg("");
    try {
      const r = await tapi<{ ok: boolean; count?: number; skipCount?: number; password?: string; error?: string }>(`/api/teacher/classes/${manageClass.id}/students`, {
        method: "POST",
        body: JSON.stringify({ rows }),
      });
      if (r.ok) {
        setStuMsg(`成功添加 ${r.count ?? 0} 名学员${r.skipCount ? `，跳过 ${r.skipCount} 名重名` : ""}，默认密码 ${r.password || "123456"}`);
        setNewStuNames("");
        loadStudents(manageClass.id);
        load();
      } else setStuMsg(r.error || "添加失败");
    } catch (e: any) {
      if (e?.message === "unauthorized") { clearToken(); router.replace("/teacher/login"); return; }
      setStuMsg(e?.message || "添加失败");
    } finally {
      setAddingStu(false);
    }
  };

  const delStudent = async (sid: number) => {
    if (!window.confirm("确定删除该学员？其答题记录将一并删除。")) return;
    try {
      const r = await tapi<{ ok: boolean; error?: string }>(`/api/teacher/students/${sid}`, { method: "DELETE" });
      if (r.ok) { loadStudents(manageClass.id); load(); }
      else setStuMsg(r.error || "删除失败");
    } catch (e: any) {
      if (e?.message === "unauthorized") { clearToken(); router.replace("/teacher/login"); return; }
      setStuMsg(e?.message || "删除失败");
    }
  };

  const resetPw = async (sid: number) => {
    const pw = window.prompt("为该学员设置新密码（至少 4 位）：", "123456");
    if (pw == null) return;
    if (pw.trim().length < 4) { setStuMsg("密码至少 4 位"); return; }
    try {
      const r = await tapi<{ ok: boolean; error?: string }>(`/api/teacher/students/${sid}`, {
        method: "PATCH",
        body: JSON.stringify({ password: pw.trim() }),
      });
      if (r.ok) setStuMsg("密码已重置");
      else setStuMsg(r.error || "重置失败");
    } catch (e: any) {
      if (e?.message === "unauthorized") { clearToken(); router.replace("/teacher/login"); return; }
      setStuMsg(e?.message || "重置失败");
    }
  };

  // 生成 6 位纯数字班级码（与学生端数字键盘输入一致）
  const randomCode = () => String(Math.floor(100000 + Math.random() * 900000));
  const switchMode = (m: "random" | "custom") => {
    setCodeMode(m);
    setFormError("");
    if (m === "random") setCCode(randomCode());
    else setCCode("");
  };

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
    if (!cName.trim()) {
      setFormError("请填写班级名称");
      return;
    }
    if (!/^\d{6}$/.test(cCode.trim())) {
      setFormError("班级码需为 6 位纯数字，学生端用数字键盘输入");
      return;
    }
    try {
      const r = await tapi<{ ok: boolean; code?: string; error?: string }>(
        "/api/teacher/classes",
        { method: "POST", body: JSON.stringify({ name: cName.trim(), code: cCode.trim(), description: cDesc.trim() }) }
      );
      if (r.ok) {
        setShowCreate(false);
        setCName(""); setCDesc(""); setCCode("");
        window.alert(`班级创建成功！\n班级码：${r.code || cCode.trim()}\n请把班级码告诉学生，学生在首页输入即可加入。`);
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
        <Button
          onClick={() => {
            setShowCreate(true);
            setFormError("");
            setCodeMode("random");
            setCCode(randomCode());
          }}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          ＋ 创建班级
        </Button>
      </div>

      {showCreate && (
        <Card className="rounded-2xl border-border">
          <CardHeader>
            <CardTitle className="text-lg">创建班级</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="class-name">班级名称 *</Label>
              <Input id="class-name" value={cName} onChange={(e) => setCName(e.target.value)} placeholder="例如：2024秋季Python入门班" />
            </div>

            <div className="space-y-3">
              <Label>班级码 *（学生凭此码登录，统一为 6 位纯数字）</Label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => switchMode("random")}
                  className={`flex-1 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${
                    codeMode === "random"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground hover:bg-accent"
                  }`}
                >
                  🎲 随机生成
                </button>
                <button
                  type="button"
                  onClick={() => switchMode("custom")}
                  className={`flex-1 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${
                    codeMode === "custom"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground hover:bg-accent"
                  }`}
                >
                  ✏️ 自定义
                </button>
              </div>

              {codeMode === "random" ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Input
                      id="class-code"
                      readOnly
                      value={cCode}
                      className="text-center text-xl font-black tracking-[0.4em] bg-muted"
                    />
                    <Button type="button" variant="outline" onClick={() => setCCode(randomCode())}>
                      换一个
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">系统自动分配 6 位数字码，不满意可点「换一个」。</p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Input
                    id="class-code"
                    type="tel"
                    inputMode="numeric"
                    maxLength={6}
                    value={cCode}
                    onChange={(e) => setCCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="请输入 6 位纯数字，例如 481209"
                    className="text-center text-xl font-black tracking-[0.4em]"
                  />
                  <p className="text-xs text-muted-foreground">自定义 6 位纯数字，若与现有班级重复会提示更换。</p>
                </div>
              )}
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
                      <TableCell className="px-4 py-3 font-mono text-primary">
                        {/^\d{6}$/.test(String(c.code || "")) ? (
                          c.code
                        ) : (
                          <span className="flex items-center gap-2">
                            <span className="text-destructive">{c.code || "—"}</span>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 px-2 text-xs"
                              onClick={async () => {
                                try {
                                  const r = await tapi<{ ok: boolean; code?: string; error?: string }>(
                                    `/api/teacher/classes/${c.id}`,
                                    { method: "PATCH", body: JSON.stringify({}) },
                                  );
                                  if (r.ok) {
                                    window.alert(`已修复为数字班级码：${r.code}\n请重新告知学生。`);
                                    load();
                                  } else {
                                    window.alert(r.error || "修复失败");
                                  }
                                } catch (e: any) {
                                  window.alert(e?.message || "修复失败");
                                }
                              }}
                            >
                              修复为数字码
                            </Button>
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{c.studentCount ?? 0}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{c.questionCount ?? 0}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{c.assignmentCount ?? 0}</TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button variant="ghost" size="sm" onClick={() => openManage(c)}>
                            管理学生
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => router.push(`/teacher/questions?classId=${c.id}`)}>
                            题目管理
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => router.push(`/teacher/assignments?classId=${c.id}`)}>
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

      {/* 学员管理面板（内嵌，选中班级后展开） */}
      {manageClass && (
        <Card className="mt-4 rounded-2xl shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">👥 {manageClass.name} · 学员管理（{stuList.length} 人）</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setManageClass(null)}>收起</Button>
            </div>
            <p className="text-xs text-muted-foreground">班级码 {manageClass.code} · 学生凭班级码 + 姓名 + 密码登录，默认密码 123456</p>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* 添加学员 */}
            <div className="space-y-2">
              <Label>添加学员（每行一个姓名；也可用「姓名,密码」指定密码，支持逗号/换行分隔批量导入）</Label>
              <textarea
                value={newStuNames}
                onChange={(e) => setNewStuNames(e.target.value)}
                placeholder={"示例：\n小明\n小红\n小刚,abc123"}
                rows={4}
                className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30"
              />
              <Button onClick={addStudents} disabled={addingStu} className="rounded-full">
                {addingStu ? "添加中..." : "➕ 添加学员"}
              </Button>
            </div>
            {stuMsg && <p className="text-sm text-blue-600">{stuMsg}</p>}

            {/* 学员列表 */}
            {stuLoading ? (
              <div className="flex justify-center py-6 text-sm text-muted-foreground">加载学员中...</div>
            ) : stuList.length === 0 ? (
              <p className="text-sm text-muted-foreground">该班还没有学员，在上方输入姓名添加。</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-4 py-2 text-left">姓名</TableHead>
                      <TableHead className="px-4 py-2 text-left">提交数</TableHead>
                      <TableHead className="px-4 py-2 text-left">正确率</TableHead>
                      <TableHead className="px-4 py-2 text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stuList.map((s: any) => (
                      <TableRow key={s.id}>
                        <TableCell className="px-4 py-2 font-medium">{s.name}</TableCell>
                        <TableCell className="px-4 py-2 text-muted-foreground">{s.totalProblem ?? 0}</TableCell>
                        <TableCell className="px-4 py-2 text-muted-foreground">{s.accuracy ?? 0}%</TableCell>
                        <TableCell className="px-4 py-2 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button variant="ghost" size="sm" onClick={() => resetPw(s.id)}>重置密码</Button>
                            <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => delStudent(s.id)}>删除</Button>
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
      )}
    </div>
  );
}

/* ========================= 题库管理 Tab ========================= */
function QuestionTab() {
  const router = useRouter();
  const [questions, setQuestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterDiff, setFilterDiff] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  const load = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) });
      if (filterType && filterType !== "all") params.set("type", filterType);
      if (filterDiff && filterDiff !== "all") params.set("difficulty", filterDiff);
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
            <SelectItem value="all">全部类型</SelectItem>
            <SelectItem value="choice">单选</SelectItem>
            <SelectItem value="multi">多选</SelectItem>
            <SelectItem value="judge">判断</SelectItem>
            <SelectItem value="program">编程</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterDiff} onValueChange={(v) => { setFilterDiff(v); setPage(1); }}>
          <SelectTrigger className="w-[140px]"><SelectValue placeholder="难度" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部难度</SelectItem>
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
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">分类</TableHead>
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
                      <TableCell className="px-4 py-3">{q.category ? <Badge variant="outline" className="text-xs">{q.category}</Badge> : "—"}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{q.submitCount ?? 0} / {q.correctCount ?? 0}</TableCell>
                      <TableCell className="px-4 py-3">
                        <Badge className={q.overallAccuracy >= 60 ? "bg-green-50 text-green-700" : q.overallAccuracy > 0 ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-500"}>
                          {q.submitCount ? `${q.overallAccuracy}%` : "未做"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right whitespace-nowrap">
                        <Button variant="ghost" size="sm" onClick={() => window.open(`/question/${q.id}`, "_blank")}>预览</Button>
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

/* ========================= 考试管理 Tab（复用 assignment 系统） ========================= */
function ExamTab() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const r = await tapi<{ ok: boolean; assignments?: any[]; error?: string }>("/api/teacher/assignments");
      if (r.ok) setTasks(r.assignments || []);
      else setError(r.error || "加载失败");
    } catch (e: any) {
      setError(e?.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  async function deleteTask(id: number) {
    if (!window.confirm("确定删除该试卷？关联的学生进度记录将一并删除，不可恢复。")) return;
    try {
      const r = await tapi<{ ok: boolean; error?: string }>(`/api/teacher/assignments/${id}`, { method: "DELETE" });
      if (r.ok) load();
      else window.alert(r.error || "删除失败");
    } catch (e: any) {
      window.alert(e?.message || "删除失败");
    }
  }

  async function toggleEnd(id: number, ended: boolean) {
    try {
      const r = await tapi<{ ok: boolean; error?: string }>(`/api/teacher/assignments/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ ended: !ended }),
      });
      if (r.ok) load();
      else window.alert(r.error || "操作失败");
    } catch (e: any) {
      window.alert(e?.message || "操作失败");
    }
  }

  if (loading) return <div className="py-20 text-center text-muted-foreground">加载中…</div>;
  if (error) return <div className="py-20 text-center text-destructive cursor-pointer" onClick={load}>🌧️ {error}（点击重试）</div>;

  const statusBadge = (t: any) => {
    if (t.ended) return <Badge className="bg-gray-100 text-gray-600">已结束</Badge>;
    if (t.publishAt && new Date(t.publishAt).getTime() > Date.now())
      return <Badge className="bg-blue-50 text-blue-700">定时发布</Badge>;
    return <Badge className="bg-emerald-50 text-emerald-700">进行中</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-foreground">试卷管理</h1>
          <p className="text-sm text-muted-foreground mt-1">管理已发布的试卷和任务，查看完成情况、结束或删除</p>
        </div>
      </div>

      <Card className="rounded-2xl border-border">
        <CardContent className="p-0">
          {tasks.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
              <p className="mb-2">暂无试卷</p>
              <p className="text-xs">前往「AI 出题」或「布置作业」创建试卷后，这里会自动展示</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-border">
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">试卷名称</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">班级</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">题目数</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">发布时间</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">截止时间</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">完成情况</TableHead>
                    <TableHead className="px-4 py-3 text-left font-semibold text-muted-foreground">状态</TableHead>
                    <TableHead className="px-4 py-3 text-right font-semibold text-muted-foreground">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tasks.map((t) => (
                    <TableRow key={t.id} className="border-b border-border/50 hover:bg-muted/50">
                      <TableCell className="px-4 py-3 font-medium text-foreground">{t.title}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{t.className || "—"}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{t.questionCount || t.item_count || 0}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground text-sm">
                        {t.publishAt ? new Date(t.publishAt).toLocaleString("zh-CN") : "—"}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground text-sm">
                        {t.deadline ? new Date(t.deadline).toLocaleString("zh-CN") : "—"}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-sm">
                        {t.submitCount > 0 ? (
                          <span className={t.completedCount === t.submitCount ? "text-green-600 font-medium" : "text-primary"}>
                            {t.completedCount}/{t.submitCount}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3">{statusBadge(t)}</TableCell>
                      <TableCell className="px-4 py-3 text-right whitespace-nowrap">
                        {!t.ended && (
                          <Button variant="ghost" size="sm" onClick={() => toggleEnd(t.id, false)}>结束</Button>
                        )}
                        {t.ended && (
                          <Button variant="ghost" size="sm" onClick={() => toggleEnd(t.id, true)}>重新开放</Button>
                        )}
                        <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10" onClick={() => deleteTask(t.id)}>删除</Button>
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