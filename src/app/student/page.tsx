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
  const [tab, setTab] = useState<"tasks" | "bank" | "records" | "stats">("bank");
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
              ["tasks", "📋 我的任务"],
              ["bank", "📚 题目练习"],
              ["records", "📝 我的记录"],
              ["stats", "📊 成绩统计"],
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