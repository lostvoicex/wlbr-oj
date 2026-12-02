"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { clearStudent, loadStudent } from "@/lib/session";
import { useStudent } from "@/hooks/use-student";
import { DIFF_LABELS, LANG_LABELS } from "@/lib/constants";
import { api } from "@/lib/client";
import { FetchError } from "@/components/error-boundary";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
import { ChangePasswordDialog } from "@/components/change-password";
import { fmtBJShort } from "@/lib/utils";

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

export default function StudentDashboard() {
  const router = useRouter();
  const { student, ready } = useStudent();
  const [tab, setTab] = useState<"tasks" | "bank" | "records" | "stats" | "wrong" | "rewards" | "resources">("rewards");
  const [questions, setQuestions] = useState<QItem[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [filters, setFilters] = useState({
    type: "all",
    difficulty: 0,
    knowledgePoint: "all",
    language: student?.classId ? "all" : "all",
  });
  const [known, setKnown] = useState<string[]>([]);
  const [fetchErr, setFetchErr] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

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
        setKnown(Array.from(new Set(k)));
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryTick]);

  // 返回列表时，自动滚动定位并高亮刚才做的题（?hl=<id>）
  const [hlId, setHlId] = useState<number | null>(null);
  useEffect(() => {
    const hl = new URLSearchParams(window.location.search).get("hl");
    if (hl) setHlId(Number(hl));
  }, []);
  useEffect(() => {
    if (hlId === null) return;
    const el = document.getElementById(`qcard-${hlId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("ring-4", "ring-indigo-300");
      const t = window.setTimeout(() => {
        el.classList.remove("ring-4", "ring-indigo-300");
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
    <main className="min-h-screen bg-slate-50">
      <header className="bg-gradient-to-r from-indigo-500 to-violet-500 px-5 py-4 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
        <div className="flex items-center gap-3">
          {/* Logo 位（占位）：明天替换为真实 logo 图片 */}
          <BrandLogo size={40} variant="light" />
          <div>
            <div className="text-[11px] font-bold leading-tight text-white/70">
              {BRAND_NAME}
            </div>
            <h1 className="text-xl font-black leading-tight">
              👋 嗨，{student.name}！
            </h1>
            <p className="text-xs text-white/85">
              {student.className} · 今天也要加油哦
            </p>
          </div>
        </div>
          <div className="flex items-center gap-3">
            <div className="hidden rounded-full bg-white/20 px-4 py-1.5 text-sm font-bold sm:block">
              正确率 {st.accuracy}%
            </div>
            <button
              onClick={() => setShowPwd(true)}
              className="rounded-full bg-white/20 px-4 py-1.5 text-sm hover:bg-white/30"
            >
              修改密码
            </button>
            <button
              onClick={() => {
                clearStudent();
                router.replace("/");
              }}
              className="rounded-full bg-white/20 px-4 py-1.5 text-sm hover:bg-white/30"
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
        accent="#8b5cf6"
      />

      <div className="mx-auto max-w-6xl px-5 py-5">
        <div className="mb-4 flex gap-2">
          {(
            [
              ["rewards", "🎁 签到积分"],
              ["tasks", "📋 我的任务"],
              ["bank", "📚 题目练习"],
              ["wrong", "❌ 错题本"],
              ["records", "📝 我的记录"],
              ["stats", "📊 成绩统计"],
              ["resources", "📖 学习资源"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`rounded-2xl px-4 py-2 text-sm font-bold transition ${
                tab === k
                  ? "bg-indigo-500 text-white shadow"
                  : "bg-white text-slate-600 shadow-sm hover:bg-indigo-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "tasks" && (
          <section>
            <h2 className="mb-3 text-lg font-black text-slate-800">📋 我的任务</h2>
            {tasks.length === 0 && (
              <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-400 shadow-sm">
                还没有布置任务，稍后看看老师有没有安排吧～
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              {tasks.map((a) => {
                const pct =
                  a.total > 0 ? Math.round((a.done / a.total) * 100) : 0;
                const doneAll = a.total > 0 && a.done >= a.total;
                const st =
                  a.overdue
                    ? { txt: "已截止", cls: "bg-red-100 text-red-600" }
                    : doneAll
                      ? { txt: "已完成", cls: "bg-green-100 text-green-600" }
                      : a.done > 0
                        ? { txt: "进行中", cls: "bg-orange-100 text-orange-600" }
                        : { txt: "未开始", cls: "bg-slate-100 text-slate-500" };
                return (
                  <button
                    key={a.id}
                    onClick={() => router.push(`/assignment/${a.id}`)}
                    className="rounded-3xl bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-black text-slate-800">
                        {a.title}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${st.cls}`}>
                        {st.txt}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {a.className} · {a.item_count} 题
                    </p>
                    <div className="mt-3 flex items-center gap-2">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${doneAll ? "bg-green-500" : a.overdue ? "bg-red-400" : "bg-indigo-500"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-xs font-bold text-slate-500">
                        {a.done}/{a.total}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-400">
                      {a.deadline ? `截止 ${fmtBJShort(a.deadline)}` : "长期有效"}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {tab === "bank" && (
          <section>
            <div className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-sm font-bold text-slate-600">题型</label>
                {[
                  ["all", "全部"],
                  ["choice", "单选"],
                  ["multi", "多选"],
                  ["judge", "判断"],
                  ["program", "编程"],
                ].map(([v, l]) => (
                  <button
                    key={v}
                    onClick={() => {
                      const f = { ...filters, type: v };
                      setFilters(f);
                      loadQuestions(f);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-sm ${
                      filters.type === v
                        ? "bg-indigo-500 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {l}
                  </button>
                ))}
                <span className="mx-1 h-5 w-px bg-slate-200" />
                <label className="text-sm font-bold text-slate-600">难度</label>
                {[0, 1, 2, 3, 4, 5].map((d) => (
                  <button
                    key={d}
                    onClick={() => {
                      const f = { ...filters, difficulty: d };
                      setFilters(f);
                      loadQuestions(f);
                    }}
                    className={`rounded-lg px-2 py-1.5 text-sm ${
                      filters.difficulty === d
                        ? "bg-amber-400 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {d === 0 ? "全部" : DIFF_LABELS[d]}
                  </button>
                ))}
                <span className="mx-1 h-5 w-px bg-slate-200" />
                <select
                  value={filters.knowledgePoint}
                  onChange={(e) => {
                    const f = { ...filters, knowledgePoint: e.target.value };
                    setFilters(f);
                    loadQuestions(f);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm"
                >
                  <option value="all">全部知识点</option>
                  {known.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {fetchErr ? (
              <FetchError
                message={fetchErr}
                onRetry={() => setRetryTick((t) => t + 1)}
              />
            ) : questions.length === 0 ? (
              <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-400">
                {filters.type === "all" &&
                !filters.difficulty &&
                filters.knowledgePoint === "all" &&
                filters.language === "all"
                  ? "暂时还没有开放的练习题目，先看看老师布置的任务吧～"
                  : "这个筛选项下还没有题目，换个条件看看吧～"}
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {questions.map((q) => (
                <button
                  key={q.id}
                  id={`qcard-${q.id}`}
                  onClick={() => {
                    // 记住当前筛选下的题目顺序，供单题页连做上一题/下一题
                    try {
                      sessionStorage.setItem("oj_q_order", JSON.stringify(questions.map((x) => x.id)));
                    } catch {}
                    router.push(`/question/${q.id}`);
                  }}
                  className="group text-left rounded-2xl bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        q.type === "choice"
                          ? "bg-sky-100 text-sky-600"
                          : q.type === "multi"
                            ? "bg-cyan-100 text-cyan-700"
                            : q.type === "judge"
                            ? "bg-emerald-100 text-emerald-600"
                            : "bg-violet-100 text-violet-600"
                      }`}
                    >
                      {TYPE_LABEL[q.type]}
                    </span>
                    {q.solved ? (
                      <span className="text-sm font-bold text-emerald-500">
                        ✅ 已通关
                      </span>
                    ) : (
                      <span className="text-amber-500">
                        {DIFF_LABELS[q.difficulty]}
                      </span>
                    )}
                  </div>
                  <h3 className="mb-1 text-base font-bold text-slate-800">
                    {q.title}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {q.knowledge_point}
                    {q.language && q.language !== "both" ? ` · ${LANG_LABELS[q.language]}` : ""}
                  </p>
                </button>
              ))}
              </div>
            )}
          </section>
        )}

        {tab === "records" && (
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-lg font-black text-slate-800">我的做题记录</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-slate-400">
                    <th className="py-2 pr-4">题目</th>
                    <th className="py-2 pr-4">知识点</th>
                    <th className="py-2 pr-4">题型</th>
                    <th className="py-2 pr-4">结果</th>
                    <th className="py-2">时间</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="py-2.5 pr-4 font-medium text-slate-700">
                        {r.questionTitle}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-500">
                        {r.knowledge_point}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-500">
                        {r.typeLabel}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                            r.isCorrect
                              ? "bg-emerald-100 text-emerald-600"
                              : "bg-rose-100 text-rose-600"
                          }`}
                        >
                          {r.isCorrect ? "✅ " : "❌ "}
                          {r.longResult}
                        </span>
                      </td>
                      <td className="py-2.5 text-xs text-slate-400">
                        {fmtBJShort(r.createdAt)}
                      </td>
                    </tr>
                  ))}
                  {records.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        还没有做题记录，快去练一道吧！
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === "stats" && (
          <section className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl bg-white p-5 text-center shadow-sm">
              <p className="text-sm text-slate-400">已做题目</p>
              <p className="text-3xl font-black text-indigo-500">{st.total}</p>
            </div>
            <div className="rounded-2xl bg-white p-5 text-center shadow-sm">
              <p className="text-sm text-slate-400">答对题目</p>
              <p className="text-3xl font-black text-emerald-500">{st.correct}</p>
            </div>
            <div className="rounded-2xl bg-white p-5 text-center shadow-sm">
              <p className="text-sm text-slate-400">正确率</p>
              <p className="text-3xl font-black text-amber-500">{st.accuracy}%</p>
            </div>

            <div className="rounded-2xl bg-white p-5 shadow-sm md:col-span-2">
              <h3 className="mb-3 font-bold text-slate-700">按题型</h3>
              <div className="space-y-2">
                {st.byType.length === 0 && (
                  <p className="text-sm text-slate-400">暂无数据</p>
                )}
                {st.byType.map((t: any) => (
                  <StatBar
                    key={t.type}
                    label={TYPE_LABEL[t.type] || t.type}
                    correct={t.correct}
                    total={t.total}
                  />
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-white p-5 shadow-sm">
              <h3 className="mb-3 font-bold text-slate-700">按难度</h3>
              <div className="space-y-2">
                {st.byDifficulty.length === 0 && (
                  <p className="text-sm text-slate-400">暂无数据</p>
                )}
                {st.byDifficulty.map((t: any) => (
                  <StatBar
                    key={t.difficulty}
                    label={DIFF_LABELS[t.difficulty]}
                    correct={t.correct}
                    total={t.total}
                  />
                ))}
              </div>
            </div>
          </section>
        )}

        {tab === "wrong" && <WrongQuestionsTab />}
        {tab === "rewards" && <RewardsTab />}
        {tab === "resources" && <ResourcesTab />}
      </div>
    </main>
  );
}

function StatBar({
  label,
  correct,
  total,
}: {
  label: string;
  correct: number;
  total: number;
}) {
  const pct = total ? Math.round((correct / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-slate-500">
        <span className="font-bold">{label}</span>
        <span>
          {correct}/{total} · {pct}%
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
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
  if (!data) return <p className="py-8 text-center text-slate-400">加载中…</p>;
  if (data.total === 0)
    return (
      <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
        <p className="text-4xl mb-2">🎉</p>
        <p className="font-bold text-slate-700">还没有错题！</p>
        <p className="text-sm text-slate-400">继续保持，你做得很棒！</p>
      </div>
    );

  const groups = data.groups || {};
  const kpNames = Object.keys(groups);

  return (
    <section>
      <div className="mb-4 flex items-center gap-2">
        <h2 className="text-lg font-black text-slate-800">❌ 错题本</h2>
        <span className="rounded-full bg-red-100 px-3 py-0.5 text-sm font-bold text-red-600">
          共 {data.total} 题
        </span>
      </div>
      <div className="space-y-4">
        {kpNames.map((kp) => (
          <div key={kp} className="rounded-2xl bg-white p-4 shadow-sm">
            <h3 className="mb-3 flex items-center gap-2 font-bold text-slate-700">
              <span className="rounded-lg bg-indigo-100 px-2 py-0.5 text-sm text-indigo-600">{kp}</span>
              <span className="text-sm text-slate-400">{groups[kp].length} 题</span>
            </h3>
            <div className="space-y-2">
              {groups[kp].map((q: any) => (
                <div
                  key={q.questionId}
                  className="flex items-center gap-3 rounded-xl border border-slate-100 p-3 transition hover:border-indigo-200 hover:bg-indigo-50/30"
                >
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                    q.type === "program" ? "bg-emerald-100 text-emerald-600" :
                    q.type === "multi" ? "bg-cyan-100 text-cyan-600" :
                    q.type === "judge" ? "bg-purple-100 text-purple-600" :
                    "bg-blue-100 text-blue-600"
                  }`}>
                    {q.type === "program" ? "编程" : q.type === "multi" ? "多选" : q.type === "judge" ? "判断" : "单选"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-700">{q.title}</p>
                    <p className="text-xs text-slate-400">
                      难度{"★".repeat(q.difficulty)} · 上次：{q.lastResult}
                    </p>
                  </div>
                  <button
                    onClick={() => router.push(`/question/${q.questionId}?studentId=${loadStudent()?.id}`)}
                    className="shrink-0 rounded-xl bg-indigo-500 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-indigo-600"
                  >
                    重做
                  </button>
                </div>
              ))}
            </div>
          </div>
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
      <div className="rounded-2xl bg-gradient-to-br from-amber-400 to-orange-400 p-5 text-white shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm opacity-90">我的积分</p>
            <p className="text-4xl font-black">{points}</p>
          </div>
          <button
            onClick={doCheckIn}
            disabled={checkedToday || loading}
            className={`rounded-2xl px-6 py-3 font-bold transition ${
              checkedToday ? "bg-white/30 cursor-not-allowed" : "bg-white text-orange-500 hover:scale-105"
            }`}
          >
            {checkedToday ? "今日已签 ✓" : loading ? "签到中…" : "每日签到 +5"}
          </button>
        </div>
        {msg && <p className="mt-2 text-sm font-medium">{msg}</p>}
        <div className="mt-3 flex gap-1">
          {Array.from({ length: 7 }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const ds = d.toISOString().slice(0, 10);
            return (
              <div key={i} className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs ${
                checkInDays.includes(ds) ? "bg-white/80 text-orange-500" : "bg-white/20"
              }`}>
                {d.getDate()}
              </div>
            );
          })}
        </div>
      </div>

      {/* 礼品兑换 */}
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="mb-3 font-bold text-slate-700">🎁 积分商城</h3>
        {gifts.length === 0 ? (
          <p className="text-sm text-slate-400">商城正在准备中…</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {gifts.map((g) => (
              <div key={g.id} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-2xl">🎁</div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-700">{g.name}</p>
                  <p className="text-xs text-slate-400">{g.description}</p>
                  <p className="text-sm font-bold text-amber-500">{g.pointsRequired} 积分</p>
                </div>
                <button
                  onClick={() => redeem(g.id, g.name, g.pointsRequired)}
                  disabled={points < g.pointsRequired}
                  className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    points < g.pointsRequired
                      ? "bg-slate-100 text-slate-300 cursor-not-allowed"
                      : "bg-amber-500 text-white hover:bg-amber-600"
                  }`}
                >
                  兑换
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 积分明细 */}
      {history.length > 0 && (
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <h3 className="mb-3 font-bold text-slate-700">📋 积分明细</h3>
          <div className="space-y-1">
            {history.map((h, i) => (
              <div key={i} className="flex items-center justify-between border-b border-slate-50 py-2 text-sm">
                <span className="text-slate-600">{h.reason}</span>
                <span className={`font-bold ${h.delta > 0 ? "text-emerald-500" : "text-red-400"}`}>
                  {h.delta > 0 ? "+" : ""}{h.delta}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/* =================== 学习资源 =================== */
function ChapterReader({ chapter, onBack }: { chapter: any; onBack: () => void }) {
  const [quizAnswer, setQuizAnswer] = useState<number | null>(null);

  return (
    <div className="space-y-4">
      <button
        onClick={onBack}
        className="flex items-center gap-1 text-sm font-medium text-indigo-500 hover:text-indigo-600"
      >
        ← 返回章节列表
      </button>

      <div className="rounded-2xl bg-white p-6 shadow-sm">
        <h3 className="text-lg font-bold text-slate-800">{chapter.title}</h3>
        <div className="mt-2 flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-2">
          <span className="text-sm">🎯</span>
          <p className="text-sm text-indigo-600">{chapter.goal}</p>
        </div>

        {/* 正文 */}
        <div className="mt-4 space-y-3">
          {chapter.content.map((p: string, i: number) => (
            <p key={i} className="text-sm leading-7 text-slate-600">{p}</p>
          ))}
        </div>

        {/* 代码示例 */}
        {chapter.code && (
          <div className="mt-4">
            <p className="mb-2 text-sm font-bold text-slate-700">💻 代码示例 ({chapter.code.lang})</p>
            <pre className="overflow-x-auto rounded-xl bg-slate-900 p-4">
              <code className="text-xs leading-6 text-slate-100">
                {chapter.code.lines.join("\n")}
              </code>
            </pre>
            <div className="mt-2 rounded-lg bg-blue-50 p-3">
              <p className="text-xs leading-5 text-slate-600">{chapter.code.explain}</p>
            </div>
          </div>
        )}

        {/* 动手试试 */}
        {chapter.tryIt && (
          <div className="mt-4 rounded-xl bg-emerald-50/60 p-4">
            <p className="mb-1 text-sm font-bold text-emerald-600">✏️ 动手试试</p>
            <p className="text-sm leading-5 text-slate-600">{chapter.tryIt}</p>
          </div>
        )}

        {/* 练习题 */}
        {chapter.quiz && (
          <div className="mt-4 rounded-xl border border-slate-100 p-4">
            <p className="mb-3 text-sm font-bold text-slate-700">🧩 小测验</p>
            <p className="mb-3 text-sm text-slate-600">{chapter.quiz.q}</p>
            <div className="space-y-2">
              {chapter.quiz.options.map((opt: string, i: number) => {
                const isCorrect = i === chapter.quiz.answer;
                const isChosen = quizAnswer === i;
                let style = "border-slate-100 hover:border-indigo-200";
                if (quizAnswer !== null) {
                  if (isCorrect) style = "border-green-300 bg-green-50";
                  else if (isChosen) style = "border-red-300 bg-red-50";
                  else style = "border-slate-50 opacity-50";
                }
                return (
                  <button
                    key={i}
                    disabled={quizAnswer !== null}
                    onClick={() => setQuizAnswer(i)}
                    className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition ${style}`}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-xs">
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className="text-slate-600">{opt}</span>
                    {quizAnswer !== null && isCorrect && <span className="ml-auto text-green-600">✓</span>}
                    {quizAnswer !== null && isChosen && !isCorrect && <span className="ml-auto text-red-500">✗</span>}
                  </button>
                );
              })}
            </div>
            {quizAnswer !== null && (
              <div className="mt-3 rounded-lg bg-slate-50 p-3">
                <p className="text-xs font-bold text-slate-500">
                  {quizAnswer === chapter.quiz.answer ? "答对了！太棒了！🎉" : "没关系，看看解析～"}
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{chapter.quiz.explain}</p>
              </div>
            )}
          </div>
        )}
      </div>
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
      <button
        onClick={onBack}
        className="flex items-center gap-1 text-sm font-medium text-indigo-500 hover:text-indigo-600"
      >
        ← 返回书籍列表
      </button>

      <div className="rounded-2xl bg-white p-6 shadow-sm">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold text-slate-800">{book.title}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="text-xs text-amber-500">{book.difficulty}</span>
              <span className="text-xs text-slate-400">作者：{book.author}</span>
              <span className="text-xs text-slate-400">适合：{book.ageRange}</span>
            </div>
            <p className="mt-2 text-sm text-slate-500">{book.desc}</p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-emerald-50/60 p-3">
            <p className="mb-1 text-xs font-bold text-emerald-600">💡 推荐理由</p>
            <p className="text-xs leading-5 text-slate-600">{book.why}</p>
          </div>
          <div className="rounded-lg bg-amber-50/60 p-3">
            <p className="mb-1 text-xs font-bold text-amber-600">✏️ 阅读建议</p>
            <p className="text-xs leading-5 text-slate-600">{book.tip}</p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h4 className="mb-3 font-bold text-slate-700">📚 章节列表（共 {book.chapters.length} 章）</h4>
        <p className="mb-3 text-xs text-slate-400">点击任意章节即可开始阅读完整内容</p>
        <div className="space-y-2">
          {book.chapters.map((ch: any, i: number) => (
            <button
              key={i}
              onClick={() => setChapterIdx(i)}
              className="flex w-full items-center gap-3 rounded-xl border border-slate-100 p-3 text-left transition hover:border-indigo-200 hover:shadow-sm"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-500">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-700">{ch.title}</p>
                <p className="text-xs text-slate-400">🎯 {ch.goal}</p>
              </div>
              <span className="shrink-0 text-slate-300">→</span>
            </button>
          ))}
        </div>
      </div>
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
  if (!data) return <p className="py-8 text-center text-slate-400">加载中…</p>;

  if (selectedBook) {
    return <BookReader book={selectedBook} onBack={() => setSelectedBook(null)} />;
  }

  return (
    <section className="space-y-4">
      {/* 书籍推荐 */}
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="mb-1 font-bold text-slate-700">📖 编程书籍推荐</h3>
        <p className="mb-4 text-xs text-slate-400">点击书籍卡片即可阅读完整章节内容</p>
        <div className="space-y-5">
          {data.books.map((cat: any) => (
            <div key={cat.level}>
              <p className="mb-2 text-sm font-bold text-indigo-500">{cat.level}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {cat.items.map((b: any) => (
                  <button
                    key={b.title}
                    onClick={() => setSelectedBook(b)}
                    className="flex w-full items-start gap-2 rounded-xl border border-slate-100 p-3 text-left transition hover:border-indigo-200 hover:shadow-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-slate-700">{b.title}</p>
                        <span className="shrink-0 text-xs text-amber-500">{b.difficulty}</span>
                      </div>
                      <p className="text-xs text-slate-400">作者：{b.author} · 适合：{b.ageRange}</p>
                      <p className="mt-1 text-sm text-slate-500">{b.desc}</p>
                      <p className="mt-1 text-xs text-indigo-400">共 {b.chapters.length} 章 → 点击阅读</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 注意力提升 */}
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="mb-3 font-bold text-slate-700">🧠 专注力提升方法</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {data.attention.map((a: any) => (
            <div key={a.title} className="rounded-xl bg-amber-50/50 p-4">
              <p className="font-bold text-amber-700">{a.title}</p>
              <p className="mt-1 text-sm leading-5 text-slate-500">{a.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 竞赛信息 */}
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="mb-3 font-bold text-slate-700">🏆 编程竞赛与考级</h3>
        <div className="space-y-2">
          {data.competitions.map((c: any) => (
            <div key={c.name} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3">
              <span className="rounded-lg bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-600">{c.level}</span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-slate-700">{c.name}</p>
                <p className="text-xs text-slate-400">{c.time} · {c.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}