"use client";

import { useEffect, useState } from "react";

/* ---------- 带教师 token 的请求 ---------- */
async function tget<T>(path: string): Promise<T> {
  let token = "";
  try {
    const raw = typeof window !== "undefined" ? localStorage.getItem("oj_teacher") : null;
    if (raw) token = (JSON.parse(raw).token as string) || "";
  } catch {
    /* ignore */
  }
  const r = await fetch(path, { headers: { "x-teacher-token": token }, cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d?.ok === false) throw new Error(d?.error || `加载失败(${r.status})`);
  return d as T;
}

/* ---------- 样式辅助 ---------- */
const LEVEL: Record<string, { label: string; bar: string; chip: string; text: string }> = {
  mastered: { label: "已掌握", bar: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700 border-emerald-200", text: "text-emerald-600" },
  learning: { label: "学习中", bar: "bg-amber-400", chip: "bg-amber-50 text-amber-700 border-amber-200", text: "text-amber-600" },
  weak: { label: "待巩固", bar: "bg-rose-400", chip: "bg-rose-50 text-rose-600 border-rose-200", text: "text-rose-500" },
  none: { label: "未练习", bar: "bg-slate-300", chip: "bg-slate-50 text-slate-500 border-slate-200", text: "text-slate-400" },
};

const PERIODS: Array<{ key: string; label: string }> = [
  { key: "month", label: "月度报告" },
  { key: "quarter", label: "季度报告" },
  { key: "year", label: "年度报告" },
  { key: "all", label: "全部" },
];

function KnowledgeBar({ k }: { k: any }) {
  const lv = LEVEL[k.level] || LEVEL.none;
  return (
    <div className="flex items-center gap-2 py-1">
      <span className="w-28 shrink-0 truncate text-xs text-slate-600" title={k.knowledge_point}>
        {k.knowledge_point}
      </span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${lv.bar}`} style={{ width: `${Math.max(k.accuracy, 4)}%` }} />
      </div>
      <span className={`w-10 shrink-0 text-right text-xs font-bold ${lv.text}`}>{k.accuracy}%</span>
      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${lv.chip}`}>{lv.label}</span>
    </div>
  );
}

function Timeline({ timeline }: { timeline: any[] }) {
  if (!timeline?.length) return <p className="py-2 text-xs text-slate-400">该时间段暂无做题记录</p>;
  const max = Math.max(...timeline.map((t) => t.total), 1);
  return (
    <div className="mt-1">
      <div className="flex items-end gap-1.5" style={{ height: 64 }}>
        {timeline.map((t, i) => (
          <div key={i} className="flex flex-1 flex-col items-center justify-end" style={{ height: "100%" }}>
            <div
              className="w-full rounded-t bg-gradient-to-t from-sky-400 to-sky-300"
              style={{ height: `${Math.max((t.total / max) * 100, 6)}%` }}
              title={`${t.total}题 · 正确率${t.accuracy}%`}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5">
        {timeline.map((t, i) => (
          <div key={i} className="flex-1 text-center text-[9px] leading-tight text-slate-400">
            {String(t.bucket).slice(0, 10).replace(/^\d{4}-/, "")}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function LearningAnalytics({ classId }: { classId: number | null }) {
  const [period, setPeriod] = useState<string>("month");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<string>("all");

  useEffect(() => {
    if (classId === null) return;
    setLoading(true);
    setErr("");
    tget(`/api/teacher/analytics/${classId}?period=${period}`)
      .then((d) => setData(d))
      .catch((e) => setErr(e.message || "加载失败"))
      .finally(() => setLoading(false));
  }, [classId, period]);

  const students: any[] = data?.students || [];
  const shown = sel === "all" ? students : students.filter((s) => String(s.studentId) === sel);
  const periodLabel = PERIODS.find((p) => p.key === period)?.label || "";

  return (
    <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h3 className="font-black text-slate-800">📈 学情分析</h3>
        <div className="flex overflow-hidden rounded-full border border-slate-200">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              onClick={() => setPeriod(p.key)}
              className={`px-3 py-1 text-xs font-bold transition ${
                period === p.key ? "bg-sky-500 text-white" : "bg-white text-slate-500 hover:bg-slate-50"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <select
          value={sel}
          onChange={(e) => setSel(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
        >
          <option value="all">全部学生</option>
          {students.map((s) => (
            <option key={s.studentId} value={String(s.studentId)}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {err && <p className="py-4 text-center text-sm text-rose-500">{err}</p>}
      {loading && <p className="py-4 text-center text-sm text-slate-400">正在分析学情…</p>}

      {data && !loading && (
        <>
          {/* 报告摘要 */}
          <div className="mb-1 text-xs font-bold text-slate-400">
            {data.className} · {periodLabel}
          </div>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
            {[
              { label: "期间做题", value: data.summary.totalSubmissions },
              { label: "正确率", value: `${data.summary.accuracy}%` },
              { label: "活跃学生", value: data.summary.activeStudents },
              { label: "已掌握知识点", value: data.summary.masteredCount },
              { label: "待巩固知识点", value: data.summary.weakCount },
            ].map((c) => (
              <div key={c.label} className="rounded-xl bg-slate-50 p-3 text-center">
                <div className="text-xl font-black text-slate-700">{c.value}</div>
                <div className="text-xs text-slate-400">{c.label}</div>
              </div>
            ))}
          </div>

          {/* 班级知识点整体掌握 */}
          {data.classKnowledge?.length > 0 && (
            <div className="mb-5 rounded-xl border border-slate-100 p-4">
              <div className="mb-2 text-sm font-bold text-slate-700">班级知识点掌握概览</div>
              <div className="grid gap-x-6 md:grid-cols-2">
                {data.classKnowledge.map((k: any) => (
                  <KnowledgeBar key={k.knowledge_point} k={k} />
                ))}
              </div>
            </div>
          )}

          {/* 每生学情 */}
          {shown.length === 0 && <p className="py-6 text-center text-sm text-slate-400">暂无学生数据</p>}
          <div className="space-y-4">
            {shown.map((s) => (
              <div key={s.studentId} className="rounded-xl border border-slate-100 p-4">
                <div className="mb-2 flex flex-wrap items-center gap-3">
                  <span className="text-base font-black text-slate-800">{s.name}</span>
                  <span className="text-xs text-slate-400">
                    做题 {s.totalSubmissions} · 正确率{" "}
                    <b className={s.accuracy >= 60 ? "text-emerald-600" : "text-amber-500"}>{s.accuracy}%</b>
                  </span>
                </div>

                {s.totalSubmissions === 0 ? (
                  <p className="py-2 text-xs text-slate-400">该时间段还没有做题记录</p>
                ) : (
                  <div className="grid gap-4 lg:grid-cols-2">
                    {/* 知识点掌握度 */}
                    <div>
                      <div className="mb-1 text-xs font-bold text-slate-500">知识点掌握情况</div>
                      {s.knowledge.map((k: any) => (
                        <KnowledgeBar key={k.knowledge_point} k={k} />
                      ))}

                      {/* 已掌握 */}
                      {s.mastered.length > 0 && (
                        <div className="mt-2">
                          <span className="text-xs font-bold text-emerald-600">已掌握：</span>
                          <span className="ml-1 inline-flex flex-wrap gap-1">
                            {s.mastered.map((m: string) => (
                              <span key={m} className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] text-emerald-700">
                                ✓ {m}
                              </span>
                            ))}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* 学习进度表 */}
                    <div>
                      <div className="mb-1 text-xs font-bold text-slate-500">学习进度（{periodLabel}）</div>
                      <Timeline timeline={s.timeline} />
                    </div>
                  </div>
                )}

                {/* 薄弱点 + 针对性练习 */}
                {s.weak.length > 0 && (
                  <div className="mt-3 rounded-lg bg-rose-50/60 p-3">
                    <div className="mb-1 text-xs font-bold text-rose-500">🎯 待巩固知识点 · 针对性练习推荐</div>
                    <div className="space-y-2">
                      {s.weak.map((w: any) => (
                        <div key={w.knowledge_point} className="text-xs">
                          <span className="font-bold text-slate-700">{w.knowledge_point}</span>
                          <span className="ml-1 text-rose-400">（正确率 {w.accuracy}%）</span>
                          {w.recommend.length > 0 ? (
                            <div className="ml-3 mt-1 flex flex-wrap gap-1.5">
                              {w.recommend.map((r: any) => (
                                <span key={r.id} className="rounded-md border border-rose-200 bg-white px-2 py-0.5 text-slate-600">
                                  {r.title} <span className="text-slate-300">难度{r.difficulty}</span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="ml-2 text-slate-400">题库暂无该知识点的题，建议先出题</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
