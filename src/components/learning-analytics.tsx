"use client";

import { useEffect, useState } from "react";
import { CATEGORY_LABEL, CATEGORY_COLOR } from "@/lib/course";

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

function teacherToken(): string {
  try {
    const raw = typeof window !== "undefined" ? localStorage.getItem("oj_teacher") : null;
    return raw ? (JSON.parse(raw).token as string) || "" : "";
  } catch {
    return "";
  }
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

/** 课程体系分布图：常规课 / 考级·集训 / 比赛 的做题占比（环形图）+ 各类正确率 */
function CategoryChart({ items }: { items: any[] }) {
  const total = items.reduce((a, b) => a + (b.total || 0), 0);
  if (!items?.length || total === 0) {
    return <p className="py-3 text-xs text-slate-400">该时间段暂无做题记录，无法统计课程分布</p>;
  }
  const cx = 80;
  const cy = 80;
  const R = 60;
  const IR = 38;
  const pol = (ang: number, rad: number): [number, number] => [cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)];
  const segsRaw = items.filter((i) => i.total > 0);
  const segs: any[] = [];
  let angle = -Math.PI / 2;
  for (const it of segsRaw) {
    const frac = it.total / total;
    const a0 = angle;
    angle += frac * 2 * Math.PI;
    segs.push({ ...it, a0, a1: angle });
  }
  const arcPath = (a0: number, a1: number) => {
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const [x0, y0] = pol(a0, R);
    const [x1, y1] = pol(a1, R);
    const [x2, y2] = pol(a1, IR);
    const [x3, y3] = pol(a0, IR);
    return `M${x0.toFixed(2)},${y0.toFixed(2)} A${R},${R} 0 ${large} 1 ${x1.toFixed(2)},${y1.toFixed(2)} L${x2.toFixed(2)},${y2.toFixed(2)} A${IR},${IR} 0 ${large} 0 ${x3.toFixed(2)},${y3.toFixed(2)} Z`;
  };
  const accColor = (a: number) => (a >= 80 ? "text-emerald-600" : a >= 60 ? "text-amber-500" : "text-rose-500");

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <svg viewBox="0 0 160 160" className="h-36 w-36 shrink-0" role="img" aria-label="课程分布环形图">
        {segs.length === 1 ? (
          <circle cx={cx} cy={cy} r={(R + IR) / 2} fill="none" stroke={CATEGORY_COLOR[segs[0].category as keyof typeof CATEGORY_COLOR]} strokeWidth={R - IR} />
        ) : (
          segs.map((s) => (
            <path key={s.category} d={arcPath(s.a0, s.a1)} fill={CATEGORY_COLOR[s.category as keyof typeof CATEGORY_COLOR]}>
              <title>{`${CATEGORY_LABEL[s.category as keyof typeof CATEGORY_LABEL]} ${s.total}题（${Math.round((s.total / total) * 100)}%）`}</title>
            </path>
          ))
        )}
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize="20" fontWeight="800" fill="#334155">
          {total}
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" fontSize="10" fill="#94a3b8">
          总题数
        </text>
      </svg>
      <div className="w-full flex-1 space-y-2">
        {items.map((it) => {
          const cat = it.category as keyof typeof CATEGORY_LABEL;
          const pct = total ? Math.round((it.total / total) * 100) : 0;
          return (
            <div key={it.category} className="flex items-center gap-2">
              <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: CATEGORY_COLOR[cat] }} />
              <span className="w-20 shrink-0 text-xs font-bold text-slate-600">{CATEGORY_LABEL[cat]}</span>
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: CATEGORY_COLOR[cat] }} />
              </div>
              <span className="w-16 shrink-0 text-right text-xs text-slate-500">
                {it.total}题·{pct}%
              </span>
              <span className={`w-12 shrink-0 text-right text-xs font-bold ${accColor(it.accuracy)}`}>
                {it.total > 0 ? `${it.accuracy}%` : "—"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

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

function fmtBucket(bucket: any, period: string): string {
  const d = new Date(bucket);
  if (!isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const day = d.getDate();
    if (period === "month") return `${m}/${day}`;
    return `${y}-${String(m).padStart(2, "0")}`;
  }
  return String(bucket).slice(0, 10);
}

/** 掌握进度折线图：横轴时间段，纵轴正确率(0-100%)，纯 SVG 无第三方依赖 */
function Timeline({ timeline, period }: { timeline: any[]; period: string }) {
  if (!timeline?.length) return <p className="py-2 text-xs text-slate-400">该时间段暂无做题记录</p>;

  const W = 560;
  const H = 190;
  const PL = 36; // 左 padding（Y 轴标签）
  const PR = 14;
  const PT = 20;
  const PB = 32;
  const iw = W - PL - PR;
  const ih = H - PT - PB;
  const n = timeline.length;
  const x = (i: number) => PL + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (acc: number) => PT + ih - (Math.max(0, Math.min(100, acc)) / 100) * ih;

  const pts = timeline.map((t, i) => ({
    x: x(i),
    y: y(t.accuracy),
    acc: t.accuracy,
    total: t.total,
    label: fmtBucket(t.bucket, period),
  }));
  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${pts[n - 1].x.toFixed(1)},${PT + ih} L${pts[0].x.toFixed(1)},${PT + ih} Z`;

  return (
    <div className="mt-1">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="掌握进度折线图">
        <defs>
          <linearGradient id="progFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#34d399" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {/* Y 轴网格线 + 标签 */}
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={PL} y1={y(v)} x2={W - PR} y2={y(v)} stroke="#e2e8f0" strokeWidth={v === 0 ? 1.5 : 1} strokeDasharray={v === 0 ? "" : "3 3"} />
            <text x={PL - 6} y={y(v) + 3} textAnchor="end" fontSize="9" fill="#94a3b8">{v}%</text>
          </g>
        ))}
        {/* 面积 + 折线 */}
        {n > 1 && <path d={areaPath} fill="url(#progFill)" />}
        {n > 1 && <path d={linePath} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {/* 数据点 + 数值 */}
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={n === 1 ? 6 : 4.5} fill="#fff" stroke="#10b981" strokeWidth="2.5">
              <title>{`${p.label} · ${p.total}题 · 正确率${p.acc}%`}</title>
            </circle>
            <text x={p.x} y={p.y - 9} textAnchor="middle" fontSize="10" fontWeight="700" fill="#059669">
              {p.acc}%
            </text>
            <text x={p.x} y={H - 12} textAnchor="middle" fontSize="9" fill="#94a3b8">{p.label}</text>
            <text x={p.x} y={H - 2} textAnchor="middle" fontSize="8" fill="#cbd5e1">{p.total}题</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function LearningAnalytics({ classId }: { classId: number | null }) {
  const [period, setPeriod] = useState<string>("month");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<string>("all");
  const [assigning, setAssigning] = useState<string | null>(null);
  const [assignMsg, setAssignMsg] = useState<{ kp: string; ok: boolean; text: string } | null>(null);

  async function assignWeakness(kp: string) {
    if (!classId || assigning) return;
    setAssigning(kp);
    setAssignMsg(null);
    try {
      const r = await fetch("/api/teacher/assign-weakness", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-teacher-token": teacherToken() },
        body: JSON.stringify({ classId, knowledgePoint: kp }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.ok === false) throw new Error(d?.error || "布置失败");
      setAssignMsg({ kp, ok: true, text: `已生成作业「${d.title}」（${d.count} 题）` });
    } catch (e: any) {
      setAssignMsg({ kp, ok: false, text: e?.message || "布置失败" });
    } finally {
      setAssigning(null);
    }
  }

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
    <section id="learning-report-print" className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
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
        {data && (
          <button
            onClick={() => window.print()}
            className="no-print ml-auto rounded-full bg-slate-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            🖨️ 导出报告
          </button>
        )}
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

          {/* 课程体系分布：常规课 / 考级·集训 / 比赛 */}
          {data.categoryDistribution && (
            <div className="mb-5 rounded-xl border border-slate-100 p-4">
              <div className="mb-3 text-sm font-bold text-slate-700">🎯 课程分布 · 常规课 / 考级 / 比赛</div>
              <CategoryChart items={data.categoryDistribution} />
            </div>
          )}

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

                    {/* 掌握进度折线图 */}
                    <div>
                      <div className="mb-1 text-xs font-bold text-slate-500">📈 掌握进度趋势 · 正确率（{periodLabel}）</div>
                      <Timeline timeline={s.timeline} period={period} />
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
                          <button
                            onClick={() => assignWeakness(w.knowledge_point)}
                            disabled={assigning !== null}
                            className="no-print ml-2 rounded-full bg-rose-500 px-2.5 py-0.5 text-[10px] font-bold text-white hover:bg-rose-600 disabled:opacity-50"
                          >
                            {assigning === w.knowledge_point ? "布置中…" : "一键布置"}
                          </button>
                          {assignMsg && assignMsg.kp === w.knowledge_point && (
                            <span className={`ml-2 font-bold ${assignMsg.ok ? "text-emerald-600" : "text-rose-500"}`}>
                              {assignMsg.text}
                            </span>
                          )}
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
