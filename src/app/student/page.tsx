"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { clearStudent, loadStudent } from "@/lib/session";
import { useStudent } from "@/hooks/use-student";
import { DIFF_LABELS, LANG_LABELS } from "@/lib/constants";
import { api } from "@/lib/client";
import { FetchError } from "@/components/error-boundary";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
import { ChangePasswordDialog } from "@/components/change-password";
import { fmtBJShort } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { PROJECTS, PROJECT_LANG_LABEL, PROJECT_LANG_COLOR, PROJECT_DIFF_LABEL, type Project } from "@/lib/project-data";

interface QItem {
  id: number;
  type: string;
  language: string;
  knowledge_point: string;
  difficulty: number;
  title: string;
  solved: boolean;
}
interface RecordItem {
  id: number;
  questionTitle: string;
  typeLabel: string;
  result: string;
  longResult: string;
  isCorrect: boolean;
  createdAt: string;
  difficulty: number;
  knowledge_point: string;
}

const TYPE_LABEL: Record<string, string> = {
  choice: "单选",
  multi: "多选",
  judge: "判断",
  program: "编程",
};

const TYPE_BADGE: Record<string, { bg: string; text: string }> = {
  choice: { bg: "bg-brand-100", text: "text-brand-700" },
  multi: { bg: "bg-brand-100", text: "text-brand-700" },
  judge: { bg: "bg-brand-100", text: "text-brand-700" },
  program: { bg: "bg-brand-100", text: "text-brand-700" },
};

const DIFF_BADGE: Record<number, { bg: string; text: string; label: string }> = {
  0: { bg: "bg-brand-50", text: "text-brand-700", label: "全部" },
  1: { bg: "bg-brand-100", text: "text-brand-700", label: DIFF_LABELS[1] },
  2: { bg: "bg-amber-100", text: "text-amber-700", label: DIFF_LABELS[2] },
  3: { bg: "bg-orange-100", text: "text-orange-700", label: DIFF_LABELS[3] },
  4: { bg: "bg-orange-100", text: "text-orange-700", label: DIFF_LABELS[4] },
  5: { bg: "bg-amber-100", text: "text-amber-700", label: DIFF_LABELS[5] },
};

const TABS = [
  ["rewards", "🎁 签到积分"],
  ["tasks", "📋 我的任务"],
  ["bank", "📚 题目练习"],
  ["wrong", "❌ 错题本"],
  ["rank", "🏆 排行榜"],
  ["records", "📝 我的记录"],
  ["stats", "📊 成绩统计"],
  ["resources", "📖 学习资源"],
  ["projects", "🚀 项目实战"],
] as const;

export default function StudentDashboardPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><p className="text-muted-foreground">加载中...</p></div>}>
      <StudentDashboard />
    </Suspense>
  );
}

function StudentDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { student, ready } = useStudent();
  const [tab, setTab] = useState<"tasks" | "bank" | "records" | "stats" | "wrong" | "rewards" | "resources" | "rank" | "projects">("rewards");
  const [questions, setQuestions] = useState<QItem[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [filters, setFilters] = useState({
    type: "all",
    difficulty: 0,
    knowledgePoint: "all",
    language: "all",
  });
  const [known, setKnown] = useState<string[]>(["全部知识点"]);
  const [fetchErr, setFetchErr] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [hlId, setHlId] = useState<number | null>(null);

  const loadQuestions = useCallback(
    async (f = filters) => {
      const student = loadStudent();
      if (!student) return;
      const params = new URLSearchParams({
        studentId: String(student.id),
        type: f.type,
        difficulty: f.difficulty ? String(f.difficulty) : "",
        knowledgePoint: f.knowledgePoint,
        language: f.language,
      });
      setFetchErr("");
      try {
        const d = await api<{ questions: QItem[] }>(
          `/api/student/questions?${params}`,
        );
        setQuestions(d.questions || []);
        const k = d.questions?.map((q: QItem) => q.knowledge_point) || [];
        setKnown(["全部知识点", ...Array.from(new Set(k))]);
      } catch (e: any) {
        setQuestions([]);
        setFetchErr(e?.message || "网络开小差啦，点我重试");
      }
    },
    [],
  );

  useEffect(() => {
    if (!loadStudent()) {
      router.replace("/");
      return;
    }
    loadQuestions();
    refreshRecords();
    refreshStats();
    loadTasks();
  }, [retryTick, loadQuestions]);

  useEffect(() => {
    const hl = searchParams.get("hl");
    if (hl) setHlId(Number(hl));
  }, [searchParams]);

  useEffect(() => {
    if (hlId === null) return;
    const el = document.getElementById(`qcard-${hlId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("ring-4", "ring-primary/30");
      const t = window.setTimeout(() => {
        el.classList.remove("ring-4", "ring-primary/30");
      }, 2400);
      return () => window.clearTimeout(t);
    }
  }, [hlId, questions]);

  async function refreshRecords() {
    const s = loadStudent();
    if (!s) return;
    try {
      const d = await api<{ records: RecordItem[] }>(
        `/api/student/records?studentId=${s.id}`,
      );
      setRecords(d.records || []);
    } catch {
      setRecords([]);
    }
  }
  async function refreshStats() {
    const s = loadStudent();
    if (!s) return;
    try {
      const d = await api<any>(`/api/student/stats?studentId=${s.id}`);
      setStats(d);
    } catch {
      setStats(null);
    }
  }
  async function loadTasks() {
    const s = loadStudent();
    if (!s) return;
    try {
      const d = await api<any>(`/api/student/assignments?studentId=${s.id}`);
      setTasks(d.assignments || []);
    } catch {
      setTasks([]);
    }
  }

  if (!ready) return null;
  if (!student) return null;
  const st = stats || { total: 0, correct: 0, accuracy: 0, byType: [], byDifficulty: [] };

  return (
    <main className="min-h-screen bg-background">
      <header className="bg-primary px-4 py-4 text-primary-foreground">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo size={40} variant="light" />
            <div>
              <div className="text-[11px] font-bold leading-tight text-primary-foreground/70">
                {BRAND_NAME}
              </div>
              <h1 className="text-xl font-black leading-tight">
                👋 嗨，{student.name}！
              </h1>
              <p className="text-xs text-primary-foreground/85">
                {student.className} · 今天也要加油哦
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden rounded-full bg-white/25 px-4 py-1.5 text-sm font-bold text-white sm:block">
              正确率 {st.accuracy}%
            </div>
            <button
              className="rounded-full bg-white/25 px-4 py-1.5 text-sm font-bold text-white transition hover:bg-white/40"
              onClick={() => setShowPwd(true)}
            >
              修改密码
            </button>
            <button
              className="rounded-full bg-white/25 px-4 py-1.5 text-sm font-bold text-white transition hover:bg-white/40"
              onClick={() => {
                clearStudent();
                router.replace("/");
              }}
            >
              退出
            </button>
          </div>
        </div>
      </header>

      <ChangePasswordDialog
        open={showPwd}
        onClose={() => setShowPwd(false)}
        endpoint="/api/student/password"
        tokenHeader="x-student-token"
        tokenCacheKey="oj_student"
        accent="#ff7a45"
      />

      <div className="mx-auto max-w-6xl px-4 py-5">
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="w-full">
          <div className="mb-4 -mx-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="flex w-max flex-row flex-nowrap gap-1.5">
              {TABS.map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setTab(k as typeof tab)}
                  className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
                    tab === k
                      ? "bg-orange-500 text-white shadow-md shadow-orange-500/30"
                      : "bg-orange-50 text-slate-700 border border-orange-100 hover:bg-orange-100"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <TabsContent value="tasks" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-bold text-foreground">📋 我的任务</CardTitle>
              </CardHeader>
              <CardContent>
                {tasks.length === 0 ? (
                  <div className="rounded-2xl bg-muted p-8 text-center text-sm text-muted-foreground">
                    还没有布置任务，稍后看看老师有没有安排吧～
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {tasks.map((a) => {
                      const pct = a.total > 0 ? Math.round((a.done / a.total) * 100) : 0;
                      const doneAll = a.total > 0 && a.done >= a.total;
                      const status = a.overdue
                        ? { txt: "已截止", cls: "bg-destructive/10 text-destructive" }
                        : doneAll
                          ? { txt: "已完成", cls: "bg-brand-100 text-brand-600" }
                          : a.done > 0
                            ? { txt: "进行中", cls: "bg-amber-100 text-amber-600" }
                            : { txt: "未开始", cls: "bg-muted text-muted-foreground" };
                      return (
                        <Card
                          key={a.id}
                          className="p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md cursor-pointer"
                          onClick={() => router.push(`/assignment/${a.id}`)}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-base font-bold text-foreground">{a.title}</span>
                            <Badge variant="secondary" className={status.cls}>
                              {status.txt}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {a.className} · {a.item_count} 题
                          </p>
                          <div className="mt-3 flex items-center gap-2">
                            <Progress value={pct} className="h-2 flex-1" />
                            <span className="text-xs font-bold text-muted-foreground">
                              {a.done}/{a.total}
                            </span>
                          </div>
                          <p className="mt-2 text-xs text-muted-foreground">
                            {a.deadline ? `截止 ${fmtBJShort(a.deadline)}` : "长期有效"}
                          </p>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="bank" className="space-y-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Label className="text-sm font-medium text-foreground">题型</Label>
                  {[
                    ["all", "全部"],
                    ["choice", "单选"],
                    ["multi", "多选"],
                    ["judge", "判断"],
                    ["program", "编程"],
                  ].map(([v, l]) => (
                    <Button
                      key={v}
                      variant={filters.type === v ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        const f = { ...filters, type: v };
                        setFilters(f);
                        loadQuestions(f);
                      }}
                      className="rounded-lg px-3 py-1.5 text-sm"
                    >
                      {l}
                    </Button>
                  ))}
                  <Separator orientation="vertical" className="mx-1 h-5" />
                  <Label className="text-sm font-medium text-foreground">难度</Label>
                  {[0, 1, 2, 3, 4, 5].map((d) => (
                    <Button
                      key={d}
                      variant={filters.difficulty === d ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        const f = { ...filters, difficulty: d };
                        setFilters(f);
                        loadQuestions(f);
                      }}
                      className="rounded-lg px-2 py-1.5 text-sm"
                    >
                      {d === 0 ? "全部" : DIFF_LABELS[d]}
                    </Button>
                  ))}
                  <Separator orientation="vertical" className="mx-1 h-5" />
                  <Select value={filters.knowledgePoint} onValueChange={(v) => {
                    const f = { ...filters, knowledgePoint: v };
                    setFilters(f);
                    loadQuestions(f);
                  }}>
                    <SelectTrigger className="w-[180px]">
                      <SelectValue placeholder="全部知识点" />
                    </SelectTrigger>
                    <SelectContent>
                      {known.map((k) => (
                        <SelectItem key={k} value={k === "全部知识点" ? "all" : k}>{k}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            {fetchErr ? (
              <FetchError message={fetchErr} onRetry={() => setRetryTick((t) => t + 1)} />
            ) : questions.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-center">
                  <p className="text-sm text-muted-foreground">
                    {filters.type === "all" &&
                    !filters.difficulty &&
                    filters.knowledgePoint === "all" &&
                    filters.language === "all"
                      ? "暂时还没有开放的练习题目，先看看老师布置的任务吧～"
                      : "这个筛选项下还没有题目，换个条件看看吧～"}
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {questions.map((q) => {
                  const badge = TYPE_BADGE[q.type] || { bg: "bg-slate-100", text: "text-slate-600" };
                  return (
                    <Card
                      key={q.id}
                      id={`qcard-${q.id}`}
                      className="p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md cursor-pointer"
                      onClick={() => {
                        try {
                          sessionStorage.setItem("oj_q_order", JSON.stringify(questions.map((x) => x.id)));
                        } catch {}
                        router.push(`/question/${q.id}`);
                      }}
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <Badge variant="secondary" className={`${badge.bg} ${badge.text}`}>
                          {TYPE_LABEL[q.type]}
                        </Badge>
                        {q.solved ? (
                          <Badge variant="secondary" className="bg-brand-100 text-brand-600">
                            ✅ 已通关
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className={`${DIFF_BADGE[q.difficulty].bg} ${DIFF_BADGE[q.difficulty].text}`}>
                            {DIFF_LABELS[q.difficulty]}
                          </Badge>
                        )}
                      </div>
                      <h3 className="mb-1 text-base font-bold text-foreground">{q.title}</h3>
                      <p className="text-xs text-muted-foreground">
                        {q.knowledge_point}
                        {q.language && q.language !== "both" ? ` · ${LANG_LABELS[q.language]}` : ""}
                      </p>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="records" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-bold text-foreground">我的做题记录</CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-b text-left text-xs text-muted-foreground">
                        <TableHead className="py-2 pr-4">题目</TableHead>
                        <TableHead className="py-2 pr-4">知识点</TableHead>
                        <TableHead className="py-2 pr-4">题型</TableHead>
                        <TableHead className="py-2 pr-4">结果</TableHead>
                        <TableHead className="py-2">时间</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {records.map((r) => (
                        <TableRow key={r.id} className="border-b last:border-0">
                          <TableCell className="py-2.5 pr-4 font-medium text-foreground">{r.questionTitle}</TableCell>
                          <TableCell className="py-2.5 pr-4 text-muted-foreground">{r.knowledge_point}</TableCell>
                          <TableCell className="py-2.5 pr-4 text-muted-foreground">{r.typeLabel}</TableCell>
                          <TableCell className="py-2.5 pr-4">
                            <Badge variant="secondary" className={r.isCorrect ? "bg-brand-100 text-brand-600" : "bg-amber-100 text-amber-600"}>
                              {r.isCorrect ? "✅ " : "❌ "}{r.longResult}
                            </Badge>
                          </TableCell>
                          <TableCell className="py-2.5 text-xs text-muted-foreground">{fmtBJShort(r.createdAt)}</TableCell>
                        </TableRow>
                      ))}
                      {records.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                            还没有做题记录，快去练一道吧！
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="stats" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <StatCard label="已做题目" value={st.total} color="text-primary" icon="📝" />
              <StatCard label="答对题目" value={st.correct} color="text-brand-600" icon="✅" />
              <StatCard label="正确率" value={`${st.accuracy}%`} color="text-amber-500" icon="📊" />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="font-bold text-foreground">按题型</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {st.byType.length === 0 ? (
                    <p className="text-sm text-muted-foreground">暂无数据</p>
                  ) : (
                    st.byType.map((t: any) => (
                      <StatBar key={t.type} label={TYPE_LABEL[t.type] || t.type} correct={t.correct} total={t.total} />
                    ))
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="font-bold text-foreground">按难度</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {st.byDifficulty.length === 0 ? (
                    <p className="text-sm text-muted-foreground">暂无数据</p>
                  ) : (
                    st.byDifficulty.map((t: any) => (
                      <StatBar key={t.difficulty} label={DIFF_LABELS[t.difficulty]} correct={t.correct} total={t.total} />
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
            {st.byKnowledgePoint && st.byKnowledgePoint.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="font-bold text-foreground">能力雷达图</CardTitle>
                  <CardDescription className="text-xs text-muted-foreground">各知识点正确率一览，越满说明掌握越好</CardDescription>
                </CardHeader>
                <CardContent className="flex justify-center">
                  <RadarChart data={st.byKnowledgePoint.map((k: any) => ({ label: k.name, value: k.accuracy }))} />
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="wrong" className="space-y-4">
            <WrongQuestionsTab />
          </TabsContent>

          <TabsContent value="rank" className="space-y-4">
            <LeaderboardTab studentId={student?.id} />
          </TabsContent>

          <TabsContent value="rewards" className="space-y-4">
            <RewardsTab />
          </TabsContent>

          <TabsContent value="resources" className="space-y-4">
            <ResourcesTab />
          </TabsContent>

          <TabsContent value="projects" className="space-y-4">
            <ProjectsTab />
          </TabsContent>
        </Tabs>
      </div>
    </main>
  );
}

function StatCard({ label, value, color, icon }: { label: string; value: number | string; color: string; icon: string }) {
  return (
    <Card>
      <CardContent className="p-5 text-center">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={`text-3xl font-black ${color}`}>{value}</p>
      </CardContent>
    </Card>
  );
}

function StatBar({ label, correct, total }: { label: string; correct: number; total: number }) {
  const pct = total ? Math.round((correct / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted-foreground">
        <span className="font-bold">{label}</span>
        <span>{correct}/{total} · {pct}%</span>
      </div>
      <Progress value={pct} className="h-2.5" />
    </div>
  );
}

function RadarChart({ data }: { data: { label: string; value: number }[] }) {
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 90;
  const n = data.length;
  if (n < 3) return <p className="py-8 text-center text-sm text-muted-foreground">至少需要 3 个知识点才能画雷达图</p>;
  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const point = (i: number, r: number) => [cx + Math.cos(angle(i)) * r, cy + Math.sin(angle(i)) * r];
  const rings = [25, 50, 75, 100];
  const dataPoints = data.map((d, i) => {
    const r = (Math.max(0, Math.min(100, d.value)) / 100) * maxR;
    return point(i, r);
  });
  const dataPath = dataPoints.map((p) => `${p[0]},${p[1]}`).join(" ");
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {rings.map((ring) => {
        const pts = data.map((_, i) => point(i, (ring / 100) * maxR).join(",")).join(" ");
        return <polygon key={ring} points={pts} fill="none" stroke="#e2e8f0" strokeWidth={1} />;
      })}
      {data.map((_, i) => {
        const [x, y] = point(i, maxR);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="#e2e8f0" strokeWidth={1} />;
      })}
      <polygon points={dataPath} fill="rgba(255,122,69,0.15)" stroke="#ff7a45" strokeWidth={2} />
      {dataPoints.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r={3} fill="#ff7a45" />
      ))}
      {data.map((d, i) => {
        const [x, y] = point(i, maxR + 18);
        const anchor = Math.abs(x - cx) < 10 ? "middle" : x > cx ? "start" : "end";
        return (
          <text key={i} x={x} y={y} textAnchor={anchor as "middle" | "start" | "end"} className="fill-slate-600 text-[10px] font-bold">
            {d.label}
          </text>
        );
      })}
      {data.map((d, i) => {
        const r = (Math.max(0, Math.min(100, d.value)) / 100) * maxR;
        const [x, y] = point(i, r);
        return (
          <text key={`v${i}`} x={x} y={y - 6} textAnchor="middle" className="fill-slate-400 text-[9px]">
            {d.value}%
          </text>
        );
      })}
    </svg>
  );
}

/* =================== 排行榜 =================== */
function LeaderboardTab({ studentId }: { studentId?: number }) {
  const [data, setData] = useState<{ leaderboard: any[]; myRank: number | null; className: string } | null>(null);
  const [err, setErr] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    (async () => {
      setErr("");
      try {
        const d = await api<{ ok: boolean; leaderboard: any[]; myRank: number | null; className: string }>(
          `/api/student/leaderboard?studentId=${studentId}`,
        );
        if (cancelled) return;
        if (d.ok) setData({ leaderboard: d.leaderboard, myRank: d.myRank, className: d.className });
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || "加载失败");
      }
    })();
    return () => { cancelled = true; };
  }, [studentId, retry]);

  if (err) return <FetchError message={err} onRetry={() => setRetry((r) => r + 1)} />;
  if (!data) return <p className="py-10 text-center text-sm text-muted-foreground">加载中…</p>;

  const medals = ["🥇", "🥈", "🥉"];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold text-foreground">🏆 班级排行榜</CardTitle>
        <CardDescription className="text-xs text-muted-foreground">
          {data.className || "本班"} · 按答对题数排名，题数相同看正确率
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data.leaderboard.length === 0 ? (
          <p className="rounded-2xl bg-muted p-8 text-center text-sm text-muted-foreground">
            还没有同学开始练习，快来当第一个吧～
          </p>
        ) : (
          <div className="space-y-2">
            {data.leaderboard.map((s: any) => {
              const isMe = s.studentId === studentId;
              return (
                <div
                  key={s.studentId}
                  className={`flex items-center gap-3 rounded-xl p-3 transition ${
                    isMe ? "bg-brand-50 ring-2 ring-brand-200" : s.rank <= 3 ? "bg-amber-50/50" : "bg-muted/30"
                  }`}
                >
                  <span className="w-8 text-center text-lg font-black">
                    {s.rank <= 3 ? medals[s.rank - 1] : s.rank}
                  </span>
                  <div className="flex-1">
                    <p className={`text-sm font-bold ${isMe ? "text-brand-600" : "text-foreground"}`}>
                      {s.name}{isMe && "（我）"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      答对 {s.correct} 题 · 掌握 {s.done} 道 · 正确率 {s.accuracy}%
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-black text-[#ff7a45]">{s.points}</p>
                    <p className="text-[10px] text-muted-foreground">积分</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* =================== 项目实战 =================== */
function ProjectsTab() {
  const [selected, setSelected] = useState<Project | null>(null);
  const [langFilter, setLangFilter] = useState<string>("all");

  if (selected) {
    const langColor = PROJECT_LANG_COLOR[selected.language];
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSelected(null)}
              className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-bold text-slate-600 hover:bg-slate-200"
            >
              ← 返回列表
            </button>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <span className="text-4xl">{selected.icon}</span>
            <div>
              <CardTitle className="text-xl font-black text-foreground">{selected.title}</CardTitle>
              <div className="mt-1 flex items-center gap-2">
                <span
                  className="rounded-full px-2 py-0.5 text-xs font-bold text-white"
                  style={{ background: langColor }}
                >
                  {PROJECT_LANG_LABEL[selected.language]}
                </span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700">
                  {PROJECT_DIFF_LABEL[selected.difficulty]}
                </span>
              </div>
            </div>
          </div>
          <CardDescription className="mt-2 text-sm leading-6 text-slate-600">{selected.summary}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {selected.steps.map((step, i) => (
            <div key={i} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-500 text-sm font-black text-white">
                  {i + 1}
                </span>
                <h4 className="font-bold text-slate-800">{step.title}</h4>
              </div>
              <p className="mt-2 text-sm leading-6 text-slate-600">{step.desc}</p>
              {step.code && (
                <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-900 p-4 text-sm leading-6 text-slate-100">
                  <code className="font-mono">{step.code}</code>
                </pre>
              )}
              {step.tip && (
                <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
                  <span className="font-bold">提示：</span>{step.tip}
                </div>
              )}
            </div>
          ))}
          {selected.challenge && (
            <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-green-50 p-4">
              <p className="text-sm font-black text-emerald-700">🏆 挑战任务</p>
              <p className="mt-1 text-sm leading-6 text-emerald-600">{selected.challenge}</p>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  const filtered = langFilter === "all" ? PROJECTS : PROJECTS.filter((p) => p.language === langFilter);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold text-foreground">🚀 项目实战</CardTitle>
        <CardDescription className="text-xs text-muted-foreground">
          跟着步骤动手做，把学到的知识用起来！每个项目都有完整代码和挑战任务。
        </CardDescription>
        <div className="mt-3 flex gap-1.5">
          {[["all", "全部"], ["python", "Python"], ["cpp", "C++"]].map(([val, label]) => (
            <button
              key={val}
              onClick={() => setLangFilter(val)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                langFilter === val ? "bg-orange-500 text-white" : "bg-orange-50 text-slate-600 border border-orange-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {filtered.length === 0 ? (
          <p className="rounded-2xl bg-muted p-8 text-center text-sm text-muted-foreground">
            这个分类下还没有项目教程，敬请期待～
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelected(p)}
                className="group rounded-2xl border border-slate-200 p-4 text-left transition hover:border-orange-300 hover:shadow-md"
              >
                <div className="flex items-start gap-3">
                  <span className="text-3xl">{p.icon}</span>
                  <div className="flex-1">
                    <h4 className="font-bold text-slate-800 group-hover:text-orange-600">{p.title}</h4>
                    <div className="mt-1 flex items-center gap-2">
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                        style={{ background: PROJECT_LANG_COLOR[p.language] }}
                      >
                        {PROJECT_LANG_LABEL[p.language]}
                      </span>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                        {PROJECT_DIFF_LABEL[p.difficulty]}
                      </span>
                      <span className="text-[10px] text-slate-400">{p.steps.length} 步</span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-500">{p.summary}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* =================== 错题本 =================== */
function WrongQuestionsTab() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [retry, setRetry] = useState(0);
  const router = useRouter();

  useEffect(() => {
    const s = loadStudent();
    if (!s) return;
    setErr("");
    api<any>(`/api/student/wrong-questions?studentId=${s.id}`)
      .then((d) => setData(d))
      .catch((e) => setErr(e?.message || "加载失败"));
  }, [retry]);

  if (err) return <FetchError message={err} onRetry={() => setRetry((r) => r + 1)} />;
  if (!data) return <p className="py-8 text-center text-muted-foreground">加载中…</p>;
  if (data.total === 0)
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <p className="text-4xl mb-2">🎉</p>
          <p className="font-bold text-foreground">还没有错题！</p>
          <p className="text-sm text-muted-foreground">继续保持，你做得很棒！</p>
        </CardContent>
      </Card>
    );

  const groups = data.groups || {};
  const kpNames = Object.keys(groups);

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-bold text-foreground">❌ 错题本</h2>
        <Badge variant="secondary" className="bg-amber-100 text-amber-600">
          共 {data.total} 题
        </Badge>
      </div>
      <div className="space-y-4">
        {kpNames.map((kp) => (
          <Card key={kp} className="p-4">
            <h3 className="mb-3 flex items-center gap-2 font-bold text-foreground">
              <Badge variant="secondary" className="bg-primary/10 text-primary">
                {kp}
              </Badge>
              <span className="text-sm text-muted-foreground">{groups[kp].length} 题</span>
            </h3>
            <div className="space-y-2">
              {groups[kp].map((q: any) => (
                <Card key={q.questionId} className="p-3">
                  <div className="flex items-center gap-3">
                    <Badge variant="secondary" className={q.type === "program" ? "bg-brand-100 text-brand-600" : q.type === "multi" ? "bg-brand-100 text-brand-600" : q.type === "judge" ? "bg-brand-100 text-brand-600" : "bg-brand-100 text-brand-600"}>
                      {q.type === "program" ? "编程" : q.type === "multi" ? "多选" : q.type === "judge" ? "判断" : "单选"}
                    </Badge>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{q.title}</p>
                      <p className="text-xs text-muted-foreground">
                        难度{"★".repeat(q.difficulty)} · 上次：{q.lastResult}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="default"
                      onClick={() => router.push(`/question/${q.questionId}?studentId=${loadStudent()?.id}`)}
                    >
                      重做
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}

/* =================== 签到积分 =================== */
function RewardsTab() {
  const [points, setPoints] = useState(0);
  const [history, setHistory] = useState<any[]>([]);
  const [checkInDays, setCheckInDays] = useState<string[]>([]);
  const [redemptions, setRedemptions] = useState<any[]>([]);
  const [gifts, setGifts] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const s = loadStudent();
    if (!s) return;
    Promise.all([
      api<any>(`/api/student/check-in?studentId=${s.id}`),
      api<any>(`/api/student/gifts`),
    ]).then(([ci, gf]) => {
      setPoints(ci.points || 0);
      setHistory(ci.history || []);
      setCheckInDays(ci.checkInDays || []);
      setRedemptions(ci.redemptions || []);
      setGifts(gf.gifts || []);
    }).catch(() => {});
  }, [retry]);

  const today = new Date().toISOString().slice(0, 10);
  const checkedToday = checkInDays.includes(today);

  async function doCheckIn() {
    const s = loadStudent();
    if (!s) return;
    setLoading(true);
    setMsg("");
    try {
      const d = await api<any>(`/api/student/check-in?studentId=${s.id}`, { method: "POST" });
      if (d.ok) {
        setPoints(d.totalPoints || 0);
        setMsg(`签到成功！获得 ${d.points} 积分 🎉`);
        setRetry((r) => r + 1);
      } else {
        setMsg(d.error || "签到失败");
      }
    } catch (e: any) {
      setMsg(e?.message || "网络错误");
    }
    setLoading(false);
  }

  async function redeem(giftId: number, name: string, cost: number) {
    const s = loadStudent();
    if (!s) return;
    if (!confirm(`确认用 ${cost} 积分兑换「${name}」？`)) return;
    try {
      const d = await api<any>(`/api/student/gifts/redeem?studentId=${s.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ giftId }),
      });
      if (d.ok) {
        setMsg(`兑换成功！请找老师领取「${name}」🎁`);
        setRetry((r) => r + 1);
      } else {
        setMsg(d.error || "兑换失败");
      }
    } catch (e: any) {
      setMsg(e?.message || "网络错误");
    }
  }

  return (
    <section className="space-y-4">
      {/* 签到卡片 */}
      <Card className="bg-gradient-to-br from-amber-400 to-orange-400 text-white">
        <CardContent className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm opacity-90">我的积分</p>
              <p className="text-4xl font-black">{points}</p>
            </div>
            <Button
              onClick={doCheckIn}
              disabled={checkedToday || loading}
              variant={checkedToday ? "secondary" : "default"}
              className="rounded-xl px-6 py-3 font-bold transition"
            >
              {checkedToday ? "今日已签 ✓" : loading ? "签到中…" : "每日签到 +5"}
            </Button>
          </div>
          {msg && <p className="mt-2 text-sm font-medium">{msg}</p>}
          <div className="mt-4">
            <p className="mb-2 text-xs opacity-80">最近 7 天签到</p>
            <div className="flex flex-row flex-nowrap gap-2 overflow-x-auto">
              {Array.from({ length: 7 }, (_, i) => {
                const d = new Date();
                d.setDate(d.getDate() - (6 - i));
                const ds = d.toISOString().slice(0, 10);
                const checked = checkInDays.includes(ds);
                return (
                  <div key={i} className={`flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg text-xs font-bold ${checked ? "bg-white text-orange-500" : "bg-white/20 text-white/70"}`}>
                    <span className="text-[10px] opacity-70">{["日","一","二","三","四","五","六"][d.getDay()]}</span>
                    {d.getDate()}
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 礼品兑换 */}
      <Card>
        <CardHeader>
          <CardTitle className="font-bold text-foreground">🎁 积分商城</CardTitle>
        </CardHeader>
        <CardContent>
          {gifts.length === 0 ? (
            <p className="text-sm text-muted-foreground">商城正在准备中…</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {gifts.map((g) => (
                <Card key={g.id} className="p-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-2xl">🎁</div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-foreground">{g.name}</p>
                      <p className="text-xs text-muted-foreground">{g.description}</p>
                      <p className="text-sm font-bold text-amber-500">{g.pointsRequired} 积分</p>
                    </div>
                    <Button
                      size="sm"
                      variant={points < g.pointsRequired ? "secondary" : "default"}
                      disabled={points < g.pointsRequired}
                      onClick={() => redeem(g.id, g.name, g.pointsRequired)}
                    >
                      兑换
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 积分明细 */}
      {history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="font-bold text-foreground">📋 积分明细</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-1">
              {history.map((h, i) => (
                <div key={i} className="flex items-center justify-between border-b border-border py-2 text-sm">
                  <span className="text-muted-foreground">{h.reason}</span>
                  <span className={`font-bold ${h.delta > 0 ? "text-brand-600" : "text-amber-600"}`}>
                    {h.delta > 0 ? "+" : ""}{h.delta}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  );
}

/* =================== 学习资源 =================== */
function renderBlock(block: any, key: number) {
  switch (block.type) {
    case "h2":
      return <h4 key={key} className="mt-6 mb-3 text-base font-bold text-slate-800 border-l-4 border-orange-400 pl-3">{block.text}</h4>;
    case "p":
      return <p key={key} className="text-sm leading-7 text-slate-700">{block.text}</p>;
    case "tip":
      return (
        <div key={key} className="rounded-lg bg-blue-50 border border-blue-200 p-3 my-3">
          <p className="text-sm leading-6 text-slate-700"><span className="font-bold text-blue-600">💡 提示</span>　{block.text}</p>
        </div>
      );
    case "warn":
      return (
        <div key={key} className="rounded-lg bg-orange-50 border border-orange-200 p-3 my-3">
          <p className="text-sm leading-6 text-slate-700"><span className="font-bold text-orange-600">⚠️ 常见错误</span>　{block.text}</p>
        </div>
      );
    case "fun":
      return (
        <div key={key} className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 my-3">
          <p className="text-sm leading-6 text-slate-700"><span className="font-bold text-emerald-600">🌟 趣味知识</span>　{block.text}</p>
        </div>
      );
    case "code":
      return (
        <div key={key} className="my-3">
          <pre className="overflow-x-auto rounded-xl bg-slate-900 p-4">
            <code className="text-xs leading-6 text-slate-100 font-mono">{block.lines.join("\n")}</code>
          </pre>
          <div className="mt-1.5 rounded-lg bg-slate-50 border border-slate-100 p-3">
            <p className="text-xs leading-5 text-slate-600">{block.explain}</p>
          </div>
        </div>
      );
    case "table":
      return (
        <div key={key} className="my-3 overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead><tr>{block.head.map((h: string, i: number) => <th key={i} className="border border-slate-300 bg-slate-100 px-3 py-2 font-bold text-slate-700">{h}</th>)}</tr></thead>
            <tbody>{block.rows.map((row: string[], ri: number) => <tr key={ri}>{row.map((cell: string, ci: number) => <td key={ci} className="border border-slate-200 px-3 py-2 text-slate-700">{cell}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    case "list":
      return block.ordered ? (
        <ol key={key} className="ml-6 list-decimal space-y-1.5">{block.items.map((item: string, i: number) => <li key={i} className="text-sm leading-6 text-slate-700">{item}</li>)}</ol>
      ) : (
        <ul key={key} className="ml-6 list-disc space-y-1.5">{block.items.map((item: string, i: number) => <li key={i} className="text-sm leading-6 text-slate-700">{item}</li>)}</ul>
      );
    default:
      return null;
  }
}

function ChapterReader({ chapter, onBack }: { chapter: any; onBack: () => void }) {
  const [quizAnswer, setQuizAnswer] = useState<number | null>(null);

  // 兼容：如果有 blocks 用 blocks，否则用旧 content 数组
  const blocks = chapter.blocks ?? (chapter.content?.map((p: string) => ({ type: "p", text: p })) ?? []);

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="text-primary hover:text-primary/80">
        ← 返回章节列表
      </Button>

      <Card>
        <CardContent className="p-6">
          <h3 className="text-lg font-bold text-foreground">{chapter.title}</h3>
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2">
            <span className="text-sm">🎯</span>
            <p className="text-sm text-primary">{chapter.goal}</p>
          </div>

          {/* 富文本内容 */}
          <div className="mt-4 space-y-3">
            {blocks.map((block: any, i: number) => renderBlock(block, i))}
          </div>

          {/* 兼容旧数据：独立 code 字段 */}
          {chapter.code && !chapter.blocks && (
            <div className="mt-4">
              <p className="mb-2 text-sm font-bold text-foreground">💻 代码示例 ({chapter.code.lang})</p>
              <div className="overflow-x-auto rounded-xl bg-slate-900 p-4">
                <code className="text-xs leading-6 text-slate-100">
                  {chapter.code.lines.join("\n")}
                </code>
              </div>
              <div className="mt-2 rounded-lg bg-primary/10 p-3">
                <p className="text-xs leading-5 text-primary">{chapter.code.explain}</p>
              </div>
            </div>
          )}

          {/* 动手试试 */}
          {chapter.tryIt && (
            <div className="mt-4 rounded-xl bg-brand-50/60 p-4">
              <p className="mb-1 text-sm font-bold text-brand-700">✏️ 动手试试</p>
              <p className="text-sm leading-5 text-foreground/70">{chapter.tryIt}</p>
            </div>
          )}

          {/* 练习题 */}
          {chapter.quiz && (
            <div className="mt-4 rounded-xl border border-border p-4">
              <p className="mb-3 text-sm font-bold text-foreground">🧩 小测验</p>
              <p className="mb-3 text-sm text-muted-foreground">{chapter.quiz.q}</p>
              <div className="space-y-2">
                {chapter.quiz.options.map((opt: string, i: number) => {
                  const isCorrect = i === chapter.quiz.answer;
                  const isChosen = quizAnswer === i;
                  let style = "border-border hover:border-primary/50";
                  if (quizAnswer !== null) {
                    if (isCorrect) style = "border-brand-300 bg-brand-50";
                    else if (isChosen) style = "border-amber-300 bg-amber-50";
                    else style = "border-border/50 opacity-50";
                  }
                  return (
                    <Button
                      key={i}
                      variant="outline"
                      disabled={quizAnswer !== null}
                      onClick={() => setQuizAnswer(i)}
                      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${style}`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-xs">
                        {String.fromCharCode(65 + i)}
                      </span>
                      <span className="text-muted-foreground">{opt}</span>
                      {quizAnswer !== null && isCorrect && <span className="ml-auto text-brand-600">✓</span>}
                      {quizAnswer !== null && isChosen && !isCorrect && <span className="ml-auto text-amber-500">✗</span>}
                    </Button>
                  );
                })}
              </div>
              {quizAnswer !== null && (
                <div className="mt-3 rounded-lg bg-muted p-3">
                  <p className="text-xs font-bold text-muted-foreground">
                    {quizAnswer === chapter.quiz.answer ? "答对了！太棒了！🎉" : "没关系，看看解析～"}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{chapter.quiz.explain}</p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function BookReader({ book, onBack }: { book: any; onBack: () => void }) {
  const [chapterIdx, setChapterIdx] = useState<number | null>(null);

  if (chapterIdx !== null) {
    return <ChapterReader chapter={book.chapters[chapterIdx]} onBack={() => setChapterIdx(null)} />;
  }

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="text-primary hover:text-primary/80">
        ← 返回书籍列表
      </Button>

      <Card>
        <CardContent className="p-6">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-bold text-foreground">{book.title}</h3>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="bg-amber-100 text-amber-500">{book.difficulty}</Badge>
                <span className="text-xs text-muted-foreground">作者：{book.author}</span>
                <span className="text-xs text-muted-foreground">适合：{book.ageRange}</span>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{book.desc}</p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-brand-50/60 p-3">
              <p className="mb-1 text-xs font-bold text-brand-700">💡 推荐理由</p>
              <p className="text-xs leading-5 text-foreground/70">{book.why}</p>
            </div>
            <div className="rounded-lg bg-amber-50/60 p-3">
              <p className="mb-1 text-xs font-bold text-amber-600">✏️ 阅读建议</p>
              <p className="text-xs leading-5 text-slate-600">{book.tip}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-bold text-foreground">📚 章节列表（共 {book.chapters.length} 章）</CardTitle>
          <CardDescription>点击任意章节即可开始阅读完整内容</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {book.chapters.map((ch: any, i: number) => (
              <Button
                key={i}
                variant="outline"
                onClick={() => setChapterIdx(i)}
                className="flex w-full items-center gap-3 rounded-xl p-3 text-left transition hover:border-primary/50 hover:shadow-sm"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-foreground">{ch.title}</p>
                  <p className="text-xs text-muted-foreground">🎯 {ch.goal}</p>
                </div>
                <span className="shrink-0 text-muted-foreground">→</span>
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ResourcesTab() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [retry, setRetry] = useState(0);
  const [selectedBook, setSelectedBook] = useState<any>(null);

  useEffect(() => {
    setErr("");
    api<any>(`/api/student/resources`)
      .then(setData)
      .catch((e) => setErr(e?.message || "加载失败"));
  }, [retry]);

  if (err) return <FetchError message={err} onRetry={() => setRetry((r) => r + 1)} />;
  if (!data) return <p className="py-8 text-center text-muted-foreground">加载中…</p>;

  if (selectedBook) {
    return <BookReader book={selectedBook} onBack={() => setSelectedBook(null)} />;
  }

  return (
    <section className="space-y-4">
      {/* 书籍推荐 */}
      <Card>
        <CardHeader>
          <CardTitle className="font-bold text-foreground">📖 编程书籍推荐</CardTitle>
          <CardDescription>点击书籍卡片即可阅读完整章节内容</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-5">
            {data.books.map((cat: any) => (
              <div key={cat.level} className="space-y-2">
                <p className="text-sm font-bold text-primary">{cat.level}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {cat.items.map((b: any) => (
                    <div
                      key={b.title}
                      onClick={() => setSelectedBook(b)}
                      className="cursor-pointer rounded-xl border border-slate-200 bg-white p-4 transition hover:border-primary/50 hover:shadow-sm"
                    >
                      <div className="mb-1 flex items-center gap-2">
                        <p className="font-bold leading-tight text-foreground">{b.title}</p>
                        <Badge variant="secondary" className="shrink-0 bg-amber-100 text-amber-600">{b.difficulty}</Badge>
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">作者：{b.author} · 适合：{b.ageRange}</p>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{b.desc}</p>
                      <p className="mt-2 text-xs font-medium text-primary">共 {b.chapters.length} 章 → 点击阅读</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 注意力提升 */}
      <Card>
        <CardHeader>
          <CardTitle className="font-bold text-foreground">🧠 专注力提升方法</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2">
            {data.attention.map((a: any) => (
              <Card key={a.title} className="p-4 bg-amber-50/50">
                <p className="font-bold text-amber-700">{a.title}</p>
                <p className="mt-1 text-sm leading-5 text-slate-500">{a.desc}</p>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 竞赛信息 */}
      <Card>
        <CardHeader>
          <CardTitle className="font-bold text-foreground">🏆 编程竞赛与考级</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {data.competitions.map((c: any) => (
              <Card key={c.name} className="p-3">
                <div className="flex items-center gap-3">
                  <Badge variant="secondary" className="bg-brand-100 text-brand-600">{c.level}</Badge>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-foreground">{c.name}</p>
                    <p className="text-xs text-muted-foreground">{c.time} · {c.desc}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}