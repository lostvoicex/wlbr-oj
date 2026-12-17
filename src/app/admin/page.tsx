"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
import { api } from "@/lib/client";
import { fmtBJ, fmtBJDate } from "@/lib/utils";
import { ChangePasswordButton } from "@/components/change-password";
import { ChangeUsernameButton } from "@/components/change-username";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/* ============================= 类型 ============================= */
type Teacher = {
  id: number;
  username: string;
  name: string;
  active: boolean;
  classCount: number;
  studentCount: number;
  questionCount: number;
};

type Overview = {
  teacherCount: number;
  classCount: number;
  studentCount: number;
  questionCount: number;
  totalSubmissions: number;
  activeToday: number;
  activeWeek: number;
  totalAssignments: number;
  activeAssignments: number;
};

type TeacherRow = {
  id: number;
  username: string;
  name: string;
  active: boolean;
  classCount: number;
  studentCount: number;
  questionCount: number;
  lastQuestionAt: string | null;
  lastActivityAt: string | null;
};

type QuestionRow = {
  id: number;
  title: string;
  type: string;
  language: string;
  difficulty: number;
  knowledge_point: string;
  createdAt: string;
  teacherId: number | null;
  teacherName: string;
  submitCount: number;
  correctCount: number;
  overallAccuracy: number;
  classes: {
    classId: number;
    className: string;
    studentCount: number;
    attempted: number;
    coverage: number;
    accuracy: number;
  }[];
};

/* ============================= 工具 ============================= */
const fmtTime = (iso?: string | null) => {
  const v = fmtBJ(iso);
  return v ? v : "—";
};

function fmtDate(iso?: string) {
  return fmtBJDate(iso);
}

function groupArchiveDay(d: { generated: any[]; assignments: any[] } | null) {
  const map: Record<string, { date: string; questions: any[]; assignments: any[] }> = {};
  for (const q of d?.generated ?? []) {
    const k = fmtBJDate(q?.created_at) || "未标注日期";
    (map[k] ??= { date: k, questions: [], assignments: [] }).questions.push(q);
  }
  for (const a of d?.assignments ?? []) {
    const k = fmtBJDate(a?.created_at) || "未标注日期";
    (map[k] ??= { date: k, questions: [], assignments: [] }).assignments.push(a);
  }
  return Object.values(map).sort((x, y) => y.date.localeCompare(x.date));
}

/* ============================= 主页面 ============================= */
export default function AdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"overview" | "teachers" | "archive">("overview");
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("oj_admin")) {
      router.replace("/admin/login");
    } else {
      setAuthed(true);
    }
  }, [router]);

  if (!authed) return null;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur border-b border-border">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BrandLogo size={34} />
            <span className="font-bold text-foreground">{BRAND_NAME} · 管理员</span>
          </div>
          <div className="flex items-center gap-1 text-sm">
            <Tabs defaultValue="overview" onValueChange={(v) => setTab(v as typeof tab)} className="flex gap-1">
              <TabsList className="grid grid-cols-3 bg-muted p-1 rounded-xl">
                <TabsTrigger value="overview" className="data-[state=active]:bg-background data-[state=active]:shadow-sm">全局看板</TabsTrigger>
                <TabsTrigger value="teachers" className="data-[state=active]:bg-background data-[state=active]:shadow-sm">教师账号</TabsTrigger>
                <TabsTrigger value="archive" className="data-[state=active]:bg-background data-[state=active]:shadow-sm">教学记录</TabsTrigger>
              </TabsList>
            </Tabs>
            <ChangeUsernameButton
              endpoint="/api/admin/username"
              tokenHeader="x-admin-token"
              tokenCacheKey="oj_admin"
              label="修改用户名"
              accent="#ff7a45"
              className="ml-3 font-medium text-muted-foreground hover:text-foreground"
            />
            <ChangePasswordButton
              endpoint="/api/admin/password"
              tokenHeader="x-admin-token"
              tokenCacheKey="oj_admin"
              label="修改密码"
              accent="#ff7a45"
              className="ml-3 font-medium text-muted-foreground hover:text-foreground"
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                localStorage.removeItem("oj_admin");
                router.push("/admin/login");
              }}
              className="ml-3 text-muted-foreground hover:text-foreground"
            >
              退出
            </Button>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 py-6">
        {tab === "overview" ? <OverviewTab /> : tab === "archive" ? <ArchivePanel /> : <TeachersTab />}
      </main>
    </div>
  );
}

const adminReq = (url: string) => {
  const t = localStorage.getItem("oj_admin") || "";
  return api<any>(url, { headers: { "x-admin-token": t } });
};

/* ============================= 教学记录（管理员筛选） ============================= */
function ArchivePanel() {
  const [teachers, setTeachers] = useState<{ id: number; name: string }[]>([]);
  const [sel, setSel] = useState("all");
  const [data, setData] = useState<{ generated: any[]; assignments: any[] } | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "err">("loading");

  const load = useCallback(async () => {
    setState("loading");
    try {
      const r = await adminReq(`/api/admin/overview/archive?teacherId=${sel && sel !== "all" ? sel : ""}`);
      if (r?.ok) {
        const d = r.data && typeof r.data === "object" ? r.data : r;
        setData({
          generated: (d?.generated ?? []) as any[],
          assignments: (d?.assignments ?? []) as any[],
        });
        setState("ok");
      } else setState("err");
    } catch {
      setState("err");
    }
  }, [sel]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    (async () => {
      const t = await adminReq("/api/admin/overview/teachers");
      const rows = (t?.data ?? []) as any[];
      setTeachers(rows.map((x) => ({ id: x.id, name: x.name || x.username || `${x.id}` })));
    })();
  }, []);

  const days = groupArchiveDay(data);
  return (
    <section className="space-y-4">
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-bold text-foreground">教学记录（按日期倒序）</h2>
        <Select value={sel} onValueChange={setSel}>
          <SelectTrigger className="w-[200px]"><SelectValue placeholder="全部老师" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部老师</SelectItem>
            {teachers.map((t) => (
              <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {state === "loading" && <p className="text-sm text-muted-foreground">加载中…</p>}
      {state === "err" && (
        <p className="text-sm text-amber-600">
          🌧️ 教学记录加载失败，<button className="underline" onClick={() => load()}>点此重试</button>
        </p>
      )}
      {state === "ok" && !days.length && <p className="text-sm text-muted-foreground">暂无教学记录</p>}
      {state === "ok" &&
        days.map((day) => (
          <Card key={day.date} className="rounded-2xl border-border">
            <CardContent className="space-y-3 pt-4">
              <div className="flex items-center justify-between">
                <div className="font-bold text-foreground">{day.date}</div>
                <span className="text-xs text-muted-foreground">
                  出题 {day.questions.length} · 布置 {day.assignments.length}
                </span>
              </div>
              {day.questions.map((q: any) => (
                <div key={"q" + q.id} className="flex items-center gap-3 border-b border-dashed border-border py-2 text-sm last:border-0">
                  <Badge variant="secondary" className="bg-blue-50 text-blue-600">{q.type}</Badge>
                  <span className="min-w-0 flex-1 truncate text-foreground">{q.title}</span>
                  {q.exam_ref && <span className="hidden shrink-0 text-xs text-amber-600 sm:block">{q.exam_ref}</span>}
                  <span className="shrink-0 text-xs text-muted-foreground">{q.teacherName}</span>
                </div>
              ))}
              {day.assignments.map((a: any) => (
                <div key={"a" + a.id} className="flex items-center gap-3 border-b border-dashed border-border py-2 text-sm last:border-0">
                  <Badge variant="secondary" className="bg-violet-50 text-violet-600">布置</Badge>
                  <span className="min-w-0 flex-1 truncate text-foreground">「{a.title}」→ {a.className}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{a.item_count ?? 0}题 / 完成 {a.donePercent ?? 0}%</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{a.teacherName}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
    </section>
  );
}

/* ============================= 全局看板 ============================= */
function OverviewTab() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [loadErr, setLoadErr] = useState(false);
  const [loading, setLoading] = useState(true);

  // 教师下钻
  const [activeTeacher, setActiveTeacher] = useState<number | null>(null);
  const [detailMap, setDetailMap] = useState<Record<number, any>>({});
  const [detailErr, setDetailErr] = useState<Record<number, boolean>>({});
  // 题目展开
  const [openQ, setOpenQ] = useState<Record<number, boolean>>({});

  const load = useCallback(async () => {
    setLoadErr(false);
    try {
      const [o, t, q] = await Promise.all([
        adminReq("/api/admin/overview"),
        adminReq("/api/admin/overview/teachers"),
        adminReq("/api/admin/overview/questions"),
      ]);
      if (o.ok) setOverview(o.overview);
      if (t.ok) setTeachers(t.teachers || []);
      if (q.ok) setQuestions(q.questions || []);
      if (!o.ok && !t.ok && !q.ok) setLoadErr(true);
    } catch {
      setLoadErr(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleTeacher(id: number) {
    if (activeTeacher === id) {
      setActiveTeacher(null);
      return;
    }
    setActiveTeacher(id);
    if (!detailMap[id] && !detailErr[id]) {
      try {
        const d = await adminReq(`/api/admin/overview/teachers/${id}`);
        if (d.ok) setDetailMap((m) => ({ ...m, [id]: d }));
        else setDetailErr((m) => ({ ...m, [id]: true }));
      } catch {
        setDetailErr((m) => ({ ...m, [id]: true }));
      }
    }
  }

  if (loading) return <div className="py-20 text-center text-muted-foreground">看板加载中…</div>;
  if (loadErr)
    return (
      <div className="py-20 text-center">
        <div className="text-muted-foreground mb-3">🌧️ 网络开小差啦</div>
        <Button onClick={load} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-full px-6 py-2 font-bold">
          点我重试
        </Button>
      </div>
    );

  return (
    <div className="space-y-6">
      {/* ---------- 全局总览卡片 ---------- */}
      <Card className="rounded-2xl border-border">
        <CardHeader>
          <CardTitle className="text-lg font-bold text-foreground">全局总览</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-3">
            <Stat title="教师总数" value={overview?.teacherCount ?? 0} />
            <Stat title="班级总数" value={overview?.classCount ?? 0} />
            <Stat title="学生总数" value={overview?.studentCount ?? 0} />
            <Stat title="题库题目" value={overview?.questionCount ?? 0} />
            <Stat title="累计提交" value={overview?.totalSubmissions ?? 0} />
            <Stat title="累计任务" value={overview?.totalAssignments ?? 0} />
            <Stat title="进行中任务" value={overview?.activeAssignments ?? 0} accent />
            <Stat title="今日活跃" value={overview?.activeToday ?? 0} accent />
            <Stat title="本周活跃" value={overview?.activeWeek ?? 0} accent />
          </div>
        </CardContent>
      </Card>

      {/* ---------- 教师维度 ---------- */}
      <Card className="rounded-2xl border-border">
        <CardHeader>
          <CardTitle className="text-lg font-bold text-foreground">教师维度</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {teachers.length === 0 && <p className="text-sm text-muted-foreground">暂无教师</p>}
          {teachers.map((t) => (
            <TeacherRowCard
              key={t.id}
              t={t}
              expanded={activeTeacher === t.id}
              onToggle={() => toggleTeacher(t.id)}
              detail={detailMap[t.id]}
              detailErr={detailErr[t.id]}
            />
          ))}
        </CardContent>
      </Card>

      {/* ---------- 题目维度 ---------- */}
      <Card className="rounded-2xl border-border">
        <CardHeader>
          <CardTitle className="text-lg font-bold text-foreground">题目维度</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-border">
                  <TableHead className="px-3 py-2 font-semibold text-muted-foreground">题目</TableHead>
                  <TableHead className="px-2 py-2 font-semibold text-muted-foreground">类型</TableHead>
                  <TableHead className="px-2 py-2 font-semibold text-muted-foreground">难度</TableHead>
                  <TableHead className="px-2 py-2 font-semibold text-muted-foreground">语言</TableHead>
                  <TableHead className="px-2 py-2 font-semibold text-muted-foreground">归属教师</TableHead>
                  <TableHead className="px-2 py-2 font-semibold text-muted-foreground">创建时间</TableHead>
                  <TableHead className="px-3 py-2 text-right font-semibold text-muted-foreground">整体正确率</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {questions.map((q) => (
                  <QuestionRows key={q.id} q={q} open={!!openQ[q.id]} onToggle={() => setOpenQ((m) => ({ ...m, [q.id]: !m[q.id] }))} />
                ))}
                {questions.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                      题库暂无题目
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------- 子组件 ---------- */
function Stat({ title, value, accent }: { title: string; value: number; accent?: boolean }) {
  return (
    <div className={`rounded-xl border p-3 ${accent ? "bg-orange-50 border-orange-200" : "bg-white"}`}>
      <div className={`text-2xl font-extrabold ${accent ? "text-primary" : "text-foreground"}`}>
        {value}
      </div>
      <div className="text-xs text-muted-foreground mt-1">{title}</div>
    </div>
  );
}

function TeacherRowCard({
  t,
  expanded,
  onToggle,
  detail,
  detailErr,
}: {
  t: TeacherRow;
  expanded: boolean;
  onToggle: () => void;
  detail: any;
  detailErr?: boolean;
}) {
  return (
    <div className="border border-border rounded-2xl overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 text-left hover:bg-muted/50 transition"
      >
        <div className="min-w-[140px]">
          <div className="font-semibold text-foreground">{t.name}</div>
          <div className="text-xs text-muted-foreground">
            @{t.username} · {t.active ? "正常" : "已停用"}
          </div>
        </div>
        <Chip label="班级" value={t.classCount} />
        <Chip label="学生" value={t.studentCount} />
        <Chip label="题目" value={t.questionCount} />
        <div className="text-xs text-muted-foreground ml-auto">
          <div>
            最近出题：
            <span className="text-foreground">{fmtTime(t.lastQuestionAt)}</span>
          </div>
          <div>
            最近作答：
            <span className="text-foreground">{fmtTime(t.lastActivityAt)}</span>
          </div>
        </div>
        <span
          className={`text-primary text-sm font-semibold ${expanded ? "rotate-180" : ""} transition-transform`}
        >
          ▾
        </span>
      </button>
      {expanded && (
        <div className="border-t bg-muted/30 px-4 py-4 space-y-4">
          {detailErr ? (
            <p className="text-sm text-destructive">加载失败，请稍后再试</p>
          ) : !detail ? (
            <p className="text-sm text-muted-foreground">加载中…</p>
          ) : (
            <>
              <div>
                <h3 className="text-sm font-bold text-foreground mb-2">班级（{detail.classes?.length ?? 0}）</h3>
                <div className="space-y-2">
                  {detail.classes?.map((c: any) => {
                    const tot = c.stats?.reduce((a: number, s: any) => a + (s.totalProblem || 0), 0) || 0;
                    const cor = c.stats?.reduce((a: number, s: any) => a + (s.correct || 0), 0) || 0;
                    const acc = tot ? Math.round((cor / tot) * 100) : 0;
                    return (
                      <Card key={c.id} className="rounded-xl border-border p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-foreground">{c.name}</span>
                          <span className="text-xs text-muted-foreground">
                            班级码 {c.code} · {c.studentCount} 人 · 整体正确率{" "}
                            <b className="text-green-600">{acc}%</b>
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {c.stats?.length ? (
                            c.stats.map((s: any) => (
                              <Badge
                                key={s.studentId}
                                className={s.totalProblem === 0
                                  ? "bg-gray-100 text-gray-400"
                                  : s.accuracy >= 60
                                  ? "bg-green-50 text-green-700"
                                  : "bg-amber-50 text-amber-700"}
                              >
                                {s.name} · {s.totalProblem}题 / {s.accuracy}%
                              </Badge>
                            ))
                          ) : (
                            <span className="text-xs text-muted-foreground">暂无学生</span>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground mb-2">题目（{detail.questions?.length ?? 0}）</h3>
                <div className="flex flex-wrap gap-1.5">
                  {detail.questions?.map((q: any) => (
                    <Badge key={q.id} variant="secondary" className="bg-blue-50 text-blue-700" title={`${q.knowledge_point || ""} · ${q.language}`}>
                      {q.title} ·{" "}
                      {q.type === "choice" ? "单选" : q.type === "multi" ? "多选" : q.type === "judge" ? "判断" : "编程"}
                    </Badge>
                  ))}
                  {!detail.questions?.length && <span className="text-xs text-muted-foreground">尚未出题</span>}
                </div>

                <div className="mt-5">
                  <h3 className="text-sm font-bold text-foreground mb-2">任务布置动态（{detail.assignments?.length ?? 0}）</h3>
                  <div className="space-y-2">
                    {!detail.assignments?.length && <span className="text-xs text-muted-foreground">暂无任务</span>}
                    {detail.assignments?.map((t: any) => (
                      <div key={t.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold text-foreground">{t.title}</div>
                          <div className="text-xs text-muted-foreground">{t.className} · 截止 {t.deadline ? fmtBJ(t.deadline) : "无"} · {t.itemCount ?? 0} 题</div>
                        </div>
                        <Badge className={t.ended ? "bg-gray-100 text-gray-500" : "bg-emerald-50 text-emerald-600"}>
                          {t.ended ? "已结束" : "进行中"} · 完成 {t.completionRate ?? 0}%
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-5">
                  <h3 className="text-sm font-bold text-foreground mb-2">出题动态（{detail.recentQuestions?.length ?? 0}）</h3>
                  <div className="space-y-2">
                    {!detail.recentQuestions?.length && <span className="text-xs text-muted-foreground">暂无出题</span>}
                    {detail.recentQuestions?.map((q: any) => (
                      <div key={q.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium text-foreground">{q.title}</div>
                          <div className="text-xs text-muted-foreground">{q.examRef || "—"}</div>
                        </div>
                        <span className="shrink-0 text-xs text-muted-foreground">{fmtBJ(q.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Chip({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-muted px-3 py-1 text-sm">
      <span className="text-muted-foreground">{label} </span>
      <span className="font-bold text-foreground">{value}</span>
    </div>
  );
}

function QuestionRows({
  q,
  open,
  onToggle,
}: {
  q: QuestionRow;
  open: boolean;
  onToggle: () => void;
}) {
  const typeText = q.type === "choice" ? "单选" : q.type === "multi" ? "多选" : q.type === "judge" ? "判断" : "编程";
  const diffDots = "★".repeat(Math.max(0, Math.min(5, q.difficulty)));
  return (
    <>
      <TableRow className="border-b border-border/50 hover:bg-muted/50 cursor-pointer" onClick={onToggle}>
        <TableCell className="px-3 py-3 font-medium text-foreground">{q.title}</TableCell>
        <TableCell className="px-2 py-3 text-muted-foreground"><Badge variant="secondary">{typeText}</Badge></TableCell>
        <TableCell className="px-2 py-3 text-amber-500">{diffDots || "—"}</TableCell>
        <TableCell className="px-2 py-3 text-muted-foreground"><Badge variant="outline">{q.language}</Badge></TableCell>
        <TableCell className="px-2 py-3 text-muted-foreground">{q.teacherName}</TableCell>
        <TableCell className="px-2 py-3 text-muted-foreground">{fmtDate(q.createdAt)}</TableCell>
        <TableCell className="px-3 py-3 text-right">
          <Badge className={q.overallAccuracy >= 60 ? "bg-green-50 text-green-700" : q.overallAccuracy > 0 ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-400"}>
            {q.submitCount ? `${q.overallAccuracy}%` : "未做"}
          </Badge>
        </TableCell>
      </TableRow>
      {open && (
        <TableRow>
          <TableCell colSpan={7} className="px-4 py-3 bg-muted/30">
            {q.classes.length === 0 ? (
              <p className="text-xs text-muted-foreground">暂无班级作答记录</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {q.classes.map((c) => (
                  <Card key={c.classId} className="rounded-xl border-border p-3 text-xs">
                    <div className="font-semibold text-foreground">{c.className}</div>
                    <div className="text-muted-foreground">
                      完成率 <b>{c.coverage}%</b>（{c.attempted}/{c.studentCount} 人） · 正确率{" "}
                      <b className="text-green-600">{c.accuracy}%</b>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

/* ============================= 教师账号管理 ============================= */
function TeachersTab() {
  const router = useRouter();
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  const [fName, setFName] = useState("");
  const [fUsername, setFUsername] = useState("");
  const [fPassword, setFPassword] = useState("");
  const [formMsg, setFormMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const d = await adminReq("/api/admin/teachers");
      if (d.ok) {
        setTeachers(d.teachers || []);
        setLoaded(true);
      } else if (d.error === "未授权" || d.error === "登录已过期") {
        router.push("/admin/login");
      } else {
        setError(d.error || "加载失败");
      }
    } catch (e: any) {
      setError(e?.message || "加载失败，请稍后再试");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  async function doAuthed(url: string, method: string, body?: any) {
    return api<any>(url, {
      method,
      headers: { "x-admin-token": localStorage.getItem("oj_admin") || "" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  }

  async function create() {
    if (!fName.trim() || !fUsername.trim() || !fPassword) {
      setFormMsg({ type: "err", text: "请填写完整：教师姓名、用户名、密码" });
      return;
    }
    setFormMsg(null);
    try {
      const d = await doAuthed("/api/admin/teachers", "POST", {
        name: fName.trim(),
        username: fUsername.trim(),
        password: fPassword,
      });
      if (d.ok) {
        setFormMsg({ type: "ok", text: `已创建教师「${d.teacher?.name || ""}」，用户名：${fUsername.trim()}` });
        setFName("");
        setFUsername("");
        setFPassword("");
        load();
      } else {
        setFormMsg({ type: "err", text: d.error || "创建失败" });
      }
    } catch (e: any) {
      setFormMsg({ type: "err", text: e?.message || "创建失败" });
    }
  }

  async function resetPwd(t: Teacher) {
    const np = window.prompt(`重置教师「${t.name}」的密码为：`);
    if (!np) return;
    try {
      const d = await doAuthed(`/api/admin/teachers/${t.id}`, "PATCH", { password: np });
      if (d.ok) window.alert("密码已重置");
      else window.alert(d.error || "重置失败");
    } catch (e: any) {
      window.alert(e?.message || "重置失败");
    }
  }

  async function toggleActive(t: Teacher) {
    try {
      const d = await doAuthed(`/api/admin/teachers/${t.id}`, "PATCH", { active: !t.active });
      if (d.ok) load();
      else window.alert(d.error || "操作失败");
    } catch (e: any) {
      window.alert(e?.message || "操作失败");
    }
  }

  async function del(t: Teacher) {
    if (!window.confirm(`确定删除教师「${t.name}」？其名下班级、学生、题目将一并删除，且不可恢复。`)) return;
    try {
      const d = await doAuthed(`/api/admin/teachers/${t.id}`, "DELETE");
      if (d.ok) {
        window.alert("已删除");
        load();
      } else {
        window.alert(d.error || "删除失败");
      }
    } catch (e: any) {
      window.alert(e?.message || "删除失败");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold text-foreground">教师账号管理</h1>
        <p className="text-sm text-muted-foreground mt-1">
          管理员只负责创建和管理教师账号；班级、学生、题目由各教师独立管理。
        </p>
      </div>

      {error && (
        <Button variant="outline" onClick={load} className="bg-red-50 text-red-600 border-red-200 rounded-xl px-4 py-3 text-sm w-full">
          🌧️ 网络开小差了，点我重试
        </Button>
      )}

      <Card className="rounded-2xl border-border">
        <CardHeader>
          <CardTitle className="text-lg font-bold text-foreground">创建教师账号</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label htmlFor="teacher-name">教师姓名</Label>
              <Input id="teacher-name" value={fName} onChange={(e) => setFName(e.target.value)} placeholder="教师姓名" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="teacher-username">登录用户名</Label>
              <Input id="teacher-username" value={fUsername} onChange={(e) => setFUsername(e.target.value)} placeholder="登录用户名" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="teacher-password">初始密码</Label>
              <Input id="teacher-password" type="password" value={fPassword} onChange={(e) => setFPassword(e.target.value)} placeholder="初始密码" />
            </div>
          </div>
          {formMsg && (
            <p className={`text-sm ${formMsg.type === "ok" ? "text-green-600" : "text-red-600"}`}>
              {formMsg.text}
            </p>
          )}
          <Button onClick={create} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-full px-5 py-2 font-bold">＋ 创建教师</Button>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-border">
        <CardHeader>
          <CardTitle className="text-lg font-bold text-foreground">教师列表</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 text-center text-muted-foreground">加载中…</div>
          ) : teachers.length === 0 ? (
            <div className="p-6 text-center text-muted-foreground">还没有教师，先创建一位吧</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-border">
                    <TableHead className="px-5 py-2 font-semibold text-muted-foreground">教师</TableHead>
                    <TableHead className="px-2 py-2 font-semibold text-muted-foreground">班级数</TableHead>
                    <TableHead className="px-2 py-2 font-semibold text-muted-foreground">学生数</TableHead>
                    <TableHead className="px-2 py-2 font-semibold text-muted-foreground">状态</TableHead>
                    <TableHead className="px-5 py-2 text-right font-semibold text-muted-foreground">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {teachers.map((t) => (
                    <TableRow key={t.id} className="border-b border-border/50 hover:bg-muted/50">
                      <TableCell className="px-5 py-3">
                        <div className="font-semibold text-foreground">{t.name}</div>
                        <div className="text-xs text-muted-foreground">@{t.username}</div>
                      </TableCell>
                      <TableCell className="px-2 py-3 text-muted-foreground">{t.classCount}</TableCell>
                      <TableCell className="px-2 py-3 text-muted-foreground">{t.studentCount}</TableCell>
                      <TableCell className="px-2 py-3">
                        <Badge className={t.active ? "bg-green-50 text-green-600" : "bg-red-50 text-red-500"}>
                          {t.active ? "正常" : "已停用"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-5 py-3 text-right space-x-2">
                        <Button variant="ghost" size="sm" onClick={() => resetPwd(t)} className="text-blue-600 hover:bg-blue-50">
                          重置密码
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => toggleActive(t)} className="text-amber-600 hover:bg-amber-50">
                          {t.active ? "停用" : "启用"}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => del(t)} className="text-destructive hover:bg-destructive/10">
                          删除
                        </Button>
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