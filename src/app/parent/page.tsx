"use client";

import React, { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";
import { BrandLogoFull } from "@/components/brand";
import { fmtBJShort } from "@/lib/utils";

const TYPE_LABEL: Record<string, string> = {
  choice: "单选",
  multi: "多选",
  judge: "判断",
  program: "编程",
};
const TYPE_COLOR: Record<string, string> = {
  choice: "#3b82f6",
  multi: "#06b6d4",
  judge: "#8b5cf6",
  program: "#16a34a",
};
const DIFF_COLOR: Record<number, string> = {
  1: "#22c55e",
  2: "#84cc16",
  3: "#eab308",
  4: "#f97316",
  5: "#ef4444",
};
const DIFF_LABEL: Record<number, string> = {
  1: "入门",
  2: "简单",
  3: "中等",
  4: "较难",
  5: "挑战",
};

/* ============ SVG 图表组件 ============ */

/** 环形图（甜甜圈） */
function DonutChart({
  data,
  size = 180,
}: {
  data: { label: string; value: number; color: string }[];
  size?: number;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const stroke = 28;
  const r = (size - stroke) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circ = 2 * Math.PI * r;

  let offset = 0;
  const segments = data
    .filter((d) => d.value > 0)
    .map((d) => {
      const frac = d.value / total;
      const seg = {
        ...d,
        dash: frac * circ,
        offset: offset * circ,
      };
      offset += frac;
      return seg;
    });

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
        {total === 0 ? (
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e2e8f0" strokeWidth={stroke} />
        ) : (
          segments.map((seg, i) => (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth={stroke}
              strokeDasharray={`${seg.dash} ${circ - seg.dash}`}
              strokeDashoffset={-seg.offset}
              transform={`rotate(-90 ${cx} ${cy})`}
              strokeLinecap="butt"
            />
          ))
        )}
        {total > 0 && (
          <text x={cx} y={cy - 6} textAnchor="middle" className="fill-slate-800 text-2xl font-black">
            {total}
          </text>
        )}
        {total > 0 && (
          <text x={cx} y={cy + 14} textAnchor="middle" className="fill-slate-400 text-xs">
            总题数
          </text>
        )}
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {data.map((d) => (
          <div key={d.label} className="flex items-center gap-1.5 text-sm">
            <span className="h-3 w-3 rounded-full" style={{ background: d.color }} />
            <span className="text-slate-600">{d.label}</span>
            <span className="font-bold text-slate-800">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 分组柱状图（每日正确/错误） */
function TrendBarChart({ weekly }: { weekly: any[] }) {
  if (!weekly?.length) return null;
  const maxVal = Math.max(...weekly.map((d) => d.total || 0), 1);
  const barW = 18;
  const gap = 6;
  const chartH = 140;
  const chartW = weekly.length * (barW + gap);
  const labelY = chartH + 16;

  return (
    <svg width={chartW + 20} height={chartH + 36} viewBox={`-10 -4 ${chartW + 20} ${chartH + 40}`} className="w-full overflow-visible">
      {/* Y 轴参考线 */}
      {[0, 0.5, 1].map((t) => (
        <line key={t} x1={0} x2={chartW} y1={chartH * (1 - t)} y2={chartH * (1 - t)} stroke="#f1f5f9" strokeWidth={1} />
      ))}
      {weekly.map((d, i) => {
        const x = i * (barW + gap);
        const totalH = ((d.total || 0) / maxVal) * chartH;
        const correctH = ((d.correct || 0) / maxVal) * chartH;
        const wrongH = totalH - correctH;
        const dayLabel = new Date(d.day).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
        const showLabel = i % Math.max(1, Math.ceil(weekly.length / 7)) === 0 || i === weekly.length - 1;
        return (
          <g key={i}>
            {wrongH > 0 && (
              <rect x={x} y={chartH - totalH} width={barW} height={wrongH} rx={3} fill="#fca5a5" />
            )}
            {correctH > 0 && (
              <rect x={x} y={chartH - correctH} width={barW} height={correctH} rx={3} fill="#34d399" />
            )}
            {d.total === 0 && (
              <rect x={x} y={chartH - 2} width={barW} height={2} rx={1} fill="#e2e8f0" />
            )}
            {showLabel && (
              <text x={x + barW / 2} y={labelY} textAnchor="middle" className="fill-slate-400 text-[10px]">
                {dayLabel}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** 横向柱状图（难度分布） */
function DifficultyBars({ data }: { data: any[] }) {
  if (!data?.length) return <p className="py-6 text-center text-sm text-slate-400">完成练习后会展示难度分布。</p>;
  const maxVal = Math.max(...data.map((d) => d.total || 0), 1);
  return (
    <div className="space-y-3">
      {data.map((d) => {
        const pct = ((d.total || 0) / maxVal) * 100;
        const correctPct = d.total > 0 ? ((d.correct || 0) / d.total) * 100 : 0;
        const diff = d.difficulty as number;
        return (
          <div key={diff} className="flex items-center gap-3">
            <span className="w-12 shrink-0 text-sm font-bold" style={{ color: DIFF_COLOR[diff] || "#64748b" }}>
              {DIFF_LABEL[diff] || `L${diff}`}
            </span>
            <div className="relative h-7 flex-1 overflow-hidden rounded-lg bg-slate-100">
              <div
                className="h-full rounded-lg transition-all"
                style={{ width: `${Math.max(2, pct)}%`, background: DIFF_COLOR[diff] || "#94a3b8", opacity: 0.85 }}
              />
              <div
                className="absolute top-0 left-0 h-full rounded-lg"
                style={{ width: `${(pct * correctPct) / 100}%`, background: DIFF_COLOR[diff] || "#94a3b8" }}
              />
            </div>
            <span className="w-20 shrink-0 text-right text-xs text-slate-500">
              {d.correct || 0}/{d.total || 0} 正确
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function ParentReportPage() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<any>(null);
  const [mode, setMode] = useState<"code" | "phone" | "bind">("code");
  const [range, setRange] = useState<"all" | "30" | "7">("all");
  // 绑定模式
  const [bindPhone, setBindPhone] = useState("");
  const [bindName, setBindName] = useState("");
  const [bindClassCode, setBindClassCode] = useState("");
  const [bindMsg, setBindMsg] = useState("");
  // 手机号查询模式
  const [queryPhone, setQueryPhone] = useState("");

  async function load(reportCode = code, rangeVal = range) {
    const normalized = reportCode.trim().toUpperCase();
    if (!normalized) {
      setError("请输入老师发放的家长报告码");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const rangeParam = rangeVal !== "all" ? `&range=${rangeVal}` : "";
      const data = await api<any>(`/api/parent/report?code=${encodeURIComponent(normalized)}${rangeParam}`);
      if (!data.ok) throw new Error(data.error || "报告码无效，请向老师确认");
      setReport(data.report);
      setCode(normalized);
    } catch (e: any) {
      setReport(null);
      setError(e?.message || "报告加载失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }

  async function loadByPhone(rangeVal = range) {
    const phone = queryPhone.trim();
    if (!phone) {
      setError("请输入已绑定的手机号");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const rangeParam = rangeVal !== "all" ? `&range=${rangeVal}` : "";
      const data = await api<any>(`/api/parent/report?phone=${encodeURIComponent(phone)}${rangeParam}`);
      if (!data.ok) throw new Error(data.error || "手机号未绑定，请先绑定");
      setReport(data.report);
    } catch (e: any) {
      setReport(null);
      setError(e?.message || "查询失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }

  async function switchRange(r: "all" | "30" | "7") {
    setRange(r);
    if (report) {
      if (queryPhone) await loadByPhone(r);
      else await load(code, r);
    }
  }

  async function doBind() {
    if (!bindPhone.trim() || !bindName.trim() || !bindClassCode.trim()) {
      setBindMsg("请填写完整信息");
      return;
    }
    setLoading(true);
    setBindMsg("");
    try {
      const data = await api<any>(`/api/parent/bind`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: bindPhone.trim(), studentName: bindName.trim(), classCode: bindClassCode.trim() }),
      });
      if (data.ok) {
        setBindMsg("绑定成功！可向老师获取报告码查看孩子的成长报告。");
      } else {
        setBindMsg(data.error || "绑定失败");
      }
    } catch (e: any) {
      setBindMsg(e?.message || "网络错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  }

  if (!report) {
    return (
      <main className="min-h-screen bg-[#faf7f2] px-4 py-10">
        <div className="mx-auto max-w-md rounded-3xl bg-white p-7 shadow-[0_10px_30px_rgba(0,0,0,0.06)]">
          <div className="mb-5 flex justify-center"><BrandLogoFull height={52} /></div>
          <h1 className="text-center text-2xl font-black text-slate-800">家长成长报告</h1>

          {/* 模式切换 */}
          <div className="mt-5 flex gap-1 rounded-2xl bg-slate-100 p-1">
            <button
              onClick={() => { setMode("code"); setError(""); }}
              className={`flex-1 rounded-xl py-2 text-sm font-bold transition ${mode === "code" ? "bg-white text-[#ff7a45] shadow" : "text-slate-400"}`}
            >
              报告码
            </button>
            <button
              onClick={() => { setMode("phone"); setError(""); }}
              className={`flex-1 rounded-xl py-2 text-sm font-bold transition ${mode === "phone" ? "bg-white text-[#ff7a45] shadow" : "text-slate-400"}`}
            >
              手机号查询
            </button>
            <button
              onClick={() => { setMode("bind"); setError(""); setBindMsg(""); }}
              className={`flex-1 rounded-xl py-2 text-sm font-bold transition ${mode === "bind" ? "bg-white text-[#ff7a45] shadow" : "text-slate-400"}`}
            >
              绑定手机
            </button>
          </div>

          {mode === "code" ? (
            <>
              <p className="mt-4 text-center text-sm leading-6 text-slate-500">
                输入老师为每位学生单独发放的报告码，即可查看孩子的学习进度。
              </p>
              <label className="mt-4 block text-sm font-bold text-slate-600" htmlFor="parent-code">家长报告码</label>
              <input
                id="parent-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && load()}
                placeholder="例如：WLB8A2K6M9"
                autoCapitalize="characters"
                autoComplete="off"
                className="mt-2 w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-center font-mono text-lg tracking-widest outline-none focus:border-[#ff7a45]"
              />
              {error && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-600">{error}</p>}
              <button
                onClick={() => load()}
                disabled={loading}
                className="mt-4 min-h-11 w-full rounded-full bg-[#ff7a45] py-3 font-black text-white shadow-md transition hover:brightness-105 disabled:opacity-50"
              >
                {loading ? "正在读取报告…" : "查看成长报告"}
              </button>
            </>
          ) : mode === "phone" ? (
            <>
              <p className="mt-4 text-center text-sm leading-6 text-slate-500">
                已绑定手机的家长，直接输入手机号即可查看报告，无需报告码。
              </p>
              <label className="mt-4 block text-sm font-bold text-slate-600" htmlFor="parent-phone">手机号</label>
              <input
                id="parent-phone"
                value={queryPhone}
                onChange={(e) => setQueryPhone(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && loadByPhone()}
                placeholder="请输入11位手机号"
                maxLength={11}
                className="mt-2 w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-center text-lg tracking-widest outline-none focus:border-[#ff7a45]"
              />
              {error && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-600">{error}</p>}
              <button
                onClick={() => loadByPhone()}
                disabled={loading}
                className="mt-4 min-h-11 w-full rounded-full bg-[#ff7a45] py-3 font-black text-white shadow-md transition hover:brightness-105 disabled:opacity-50"
              >
                {loading ? "正在读取报告…" : "查看成长报告"}
              </button>
              <p className="mt-3 text-center text-xs text-slate-400">
                还没绑定？点击上方「绑定手机」先绑定
              </p>
            </>
          ) : (
            <>
              <p className="mt-4 text-center text-sm leading-6 text-slate-500">
                绑定手机后，无需每次输入报告码。请填写孩子的信息进行绑定。
              </p>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-sm font-bold text-slate-600">家长手机号</label>
                  <input
                    value={bindPhone}
                    onChange={(e) => setBindPhone(e.target.value)}
                    placeholder="请输入11位手机号"
                    maxLength={11}
                    className="mt-1 w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-sm outline-none focus:border-[#ff7a45]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-600">学生姓名</label>
                  <input
                    value={bindName}
                    onChange={(e) => setBindName(e.target.value)}
                    placeholder="孩子在学校使用的名字"
                    className="mt-1 w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-sm outline-none focus:border-[#ff7a45]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-600">班级码</label>
                  <input
                    value={bindClassCode}
                    onChange={(e) => setBindClassCode(e.target.value.toUpperCase())}
                    placeholder="6位班级码（问老师）"
                    maxLength={6}
                    className="mt-1 w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-center font-mono text-sm tracking-widest outline-none focus:border-[#ff7a45]"
                  />
                </div>
              </div>
              {bindMsg && <p className={`mt-3 rounded-xl px-3 py-2 text-sm ${bindMsg.includes("成功") ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"}`}>{bindMsg}</p>}
              <button
                onClick={doBind}
                disabled={loading}
                className="mt-4 min-h-11 w-full rounded-full bg-[#ff7a45] py-3 font-black text-white shadow-md transition hover:brightness-105 disabled:opacity-50"
              >
                {loading ? "绑定中…" : "绑定手机"}
              </button>
            </>
          )}

          <div className="mt-5 flex items-center justify-between text-sm text-slate-400">
            <Link href="/" className="hover:text-slate-600">学生入口</Link>
            <span>报告码可在老师工作台获取</span>
          </div>
        </div>
      </main>
    );
  }

  const summary = report.summary || {};
  const byType = (summary.byType || []).map((t: any) => ({
    label: TYPE_LABEL[t.type] || t.type,
    value: t.total || 0,
    color: TYPE_COLOR[t.type] || "#94a3b8",
  }));
  const byDifficulty = summary.byDifficulty || [];
  const weekly = report.weekly || [];
  const accuracy = summary.total ? Math.round((summary.correct / summary.total) * 100) : 0;

  // 薄弱点分析
  const knowledge = report.knowledge || [];
  const weakPoints = knowledge.filter((k: any) => k.accuracy < 60 && k.total >= 2);
  const strongPoints = knowledge.filter((k: any) => k.accuracy >= 80);
  const weakSuggestions: Record<string, string> = {
    "循环": "建议多做循环结构的基础题，先画流程图理清思路，再写代码。可以尝试用表格手动模拟循环过程。",
    "数组": "建议从一维数组的遍历开始练习，先理解下标概念，再逐步过渡到查找和排序。",
    "变量": "变量是编程的基础，建议通过生活中的例子（如储物柜）理解变量存储，多动手输入输出练习。",
    "条件判断": "建议用 if-else 画决策树，把生活中的选择（穿什么衣服）转化为条件判断练习。",
    "函数": "建议从简单的无参函数开始，理解「输入→处理→输出」模型，再逐步学习参数和返回值。",
    "输入输出": "建议多练习 cin/cout 和 input/print 的基本格式，注意数据类型匹配。",
    "递归": "递归较难理解，建议从斐波那契数列入手，画出调用树帮助理解。",
    "排序": "建议先掌握冒泡排序，理解比较和交换的过程，再学习选择排序和插入排序。",
  };
  const defaultSuggestion = "建议针对该知识点多做基础题，遇到不懂的及时问老师，先把概念理解透彻再挑战难题。";

  return (
    <main id="learning-report-print" className="min-h-screen bg-[#faf7f2] px-4 py-5 text-slate-800">
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white p-5 shadow-sm">
          <div>
            <BrandLogoFull height={40} />
            <h1 className="mt-3 text-2xl font-black">{report.student.name} 的成长报告</h1>
            <p className="mt-1 text-sm text-slate-500">{report.student.className} · 数据更新至 {fmtBJShort(report.generatedAt)}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-full bg-slate-100 p-1">
              {([["all", "全部"], ["30", "近30天"], ["7", "近7天"]] as const).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => switchRange(val)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${range === val ? "bg-white text-slate-800 shadow-sm" : "text-slate-400"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button onClick={() => window.print()} className="min-h-11 rounded-full border border-slate-200 px-4 text-sm font-bold text-slate-500 no-print">导出PDF</button>
            <button onClick={() => setReport(null)} className="min-h-11 rounded-full border border-slate-200 px-4 text-sm font-bold text-slate-500 no-print">切换</button>
          </div>
        </header>

        {/* 教师寄语 */}
        {report.teacherMessage && (
          <section className="rounded-3xl bg-gradient-to-br from-orange-50 to-amber-50 p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="text-2xl">✉️</span>
              <div>
                <p className="text-sm font-bold text-amber-800">老师寄语</p>
                <p className="mt-1 text-sm leading-6 text-amber-700">{report.teacherMessage}</p>
              </div>
            </div>
          </section>
        )}

        {/* 概览数字卡片 */}
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {(range !== "all" ? [
            ["本期作答", `${summary.rangeTotal || 0} 次`, "text-indigo-500"],
            ["本期答对", `${summary.rangeCorrect || 0} 次`, "text-emerald-600"],
            ["本期正确率", `${summary.rangeAccuracy || 0}%`, "text-[#ff7a45]"],
            ["累计已掌握", `${summary.done || 0} 道`, "text-sky-600"],
          ] : [
            ["累计作答", `${summary.total || 0} 次`, "text-indigo-500"],
            ["答对", `${summary.correct || 0} 次`, "text-emerald-600"],
            ["累计正确率", `${accuracy}%`, "text-[#ff7a45]"],
            ["已掌握题", `${summary.done || 0} 道`, "text-sky-600"],
          ]).map(([label, value, color]) => (
            <div key={label} className="rounded-2xl bg-white p-4 text-center shadow-sm">
              <p className="text-xs text-slate-400">{label}</p>
              <p className={`mt-1 text-2xl font-black ${color}`}>{value}</p>
            </div>
          ))}
        </section>

        {/* 整体空状态引导 */}
        {(summary.total || 0) === 0 && (report.records || []).length === 0 && (
          <section className="rounded-3xl bg-gradient-to-br from-orange-50 to-amber-50 p-6 text-center shadow-sm">
            <p className="text-4xl">🌱</p>
            <p className="mt-3 text-lg font-black text-amber-800">孩子还没有开始练习</p>
            <p className="mt-1 text-sm leading-6 text-amber-700">
              登录学生端后，在题库中选择题目开始练习，报告数据会自动更新到这里。
              <br />开始第一道题后，您就能在这里看到孩子的成长轨迹了！
            </p>
          </section>
        )}

        {/* 每日练习趋势柱状图 */}
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-black">每日练习趋势</h2>
          <p className="mt-1 text-xs text-slate-400">绿色 = 答对，浅红 = 待巩固。柱子越高说明当天练习越积极。</p>
          <div className="mt-4 overflow-x-auto">
            {weekly.length > 0 ? (
              <TrendBarChart weekly={weekly} />
            ) : (
              <p className="py-8 text-center text-sm text-slate-400">完成练习后，这里会展示每日练习趋势。</p>
            )}
          </div>
        </section>

        {/* 题型分布 + 难度分布 */}
        <section className="grid gap-5 md:grid-cols-2">
          <div className="rounded-3xl bg-white p-5 shadow-sm">
            <h2 className="text-lg font-black">题型分布</h2>
            <p className="mt-1 text-xs text-slate-400">孩子在不同题型上的练习分布。</p>
            <div className="mt-4">
              {byType.length > 0 && byType.some((t: any) => t.value > 0) ? (
                <DonutChart data={byType} />
              ) : (
                <p className="py-8 text-center text-sm text-slate-400">完成练习后展示题型分布。</p>
              )}
            </div>
          </div>
          <div className="rounded-3xl bg-white p-5 shadow-sm">
            <h2 className="text-lg font-black">难度分布</h2>
            <p className="mt-1 text-xs text-slate-400">深色部分为答对，浅色背景为全部尝试。</p>
            <div className="mt-4">
              <DifficultyBars data={byDifficulty} />
            </div>
          </div>
        </section>

        {/* 知识点掌握情况 */}
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-black">知识点掌握情况</h2>
          <p className="mt-1 text-xs text-slate-400">正确率按全部作答次数计算；建议优先关注需要巩固的内容。</p>
          <div className="mt-4 space-y-4">
            {(report.knowledge || []).map((k: any) => (
              <div key={k.name}>
                <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                  <span className="font-bold">{k.name}</span>
                  <span className="text-slate-500">{k.correct}/{k.total} 次正确 · {k.accuracy}%</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${k.accuracy >= 80 ? "bg-emerald-500" : k.accuracy >= 60 ? "bg-amber-400" : "bg-rose-400"}`} style={{ width: `${Math.max(3, k.accuracy)}%` }} />
                </div>
                <p className={`mt-1 text-xs ${k.accuracy >= 80 ? "text-emerald-600" : k.accuracy >= 60 ? "text-amber-600" : "text-rose-500"}`}>
                  {k.accuracy >= 80 ? "掌握良好" : k.accuracy >= 60 ? "正在进步" : "需要巩固"}
                </p>
              </div>
            ))}
            {!report.knowledge?.length && <p className="rounded-xl bg-slate-50 py-8 text-center text-sm text-slate-400">完成练习后，这里会展示知识点掌握情况。</p>}
          </div>
        </section>

        {/* 薄弱点分析与提升建议 */}
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-black">薄弱点分析与提升建议</h2>
          <p className="mt-1 text-xs text-slate-400">基于孩子近期作答数据自动识别，正确率低于 60% 的知识点会标红展示。</p>
          <div className="mt-4 space-y-4">
            {weakPoints.length > 0 ? (
              weakPoints.map((k: any) => (
                <div key={k.name} className="rounded-2xl border border-rose-100 bg-rose-50/50 p-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-600">需关注</span>
                    <span className="font-bold text-slate-800">{k.name}</span>
                    <span className="text-sm text-rose-500">正确率 {k.accuracy}%</span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {weakSuggestions[k.name] || defaultSuggestion}
                  </p>
                </div>
              ))
            ) : (
              <div className="rounded-2xl bg-emerald-50 p-4">
                <p className="text-sm font-bold text-emerald-600">目前没有明显的薄弱知识点，继续保持！</p>
                {strongPoints.length > 0 && (
                  <p className="mt-1 text-xs text-emerald-500">
                    掌握良好的知识点：{strongPoints.map((s: any) => s.name).join("、")}
                  </p>
                )}
              </div>
            )}
            {/* 整体建议 */}
            <div className="rounded-2xl bg-amber-50 p-4">
              <p className="text-sm font-bold text-amber-700">整体提升建议</p>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
                {accuracy < 60 ? (
                  <li>当前整体正确率偏低，建议从基础题开始，确保每个知识点都有足够的练习量。</li>
                ) : accuracy < 80 ? (
                  <li>正确率在进步中，建议针对薄弱知识点重点突破，同时保持每日练习习惯。</li>
                ) : (
                  <li>掌握情况很好！可以适当挑战更高难度的题目，参加编程竞赛拓展视野。</li>
                )}
                {(summary.total || 0) < 20 && (
                  <li>练习量还比较少，建议每天至少完成 3-5 道题，循序渐进。</li>
                )}
                {weakPoints.length >= 2 && (
                  <li>多个知识点需要巩固，建议一次专注一个知识点，练熟后再进入下一个。</li>
                )}
                {byType.find((t: any) => t.label === "编程" && t.value > 0 && summary.byType?.find((s: any) => s.type === "program" && s.correct / s.total < 0.5)) && (
                  <li>编程题正确率偏低，建议先理解题目要求，写出思路再动手编码，遇到编译错误不要急，逐行检查。</li>
                )}
              </ul>
            </div>
          </div>
        </section>

        {/* 近期试卷任务 */}
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-black">近期试卷任务</h2>
          <div className="mt-3 space-y-2">
            {(report.assignments || []).map((a: any) => (
              <div key={a.id} className="rounded-2xl bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">{a.title}</p>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${a.done === a.total && a.total > 0 ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-700"}`}>
                    {a.done === a.total && a.total > 0 ? "已完成" : "进行中"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">答对 {a.done}/{a.total} 题{a.deadline ? ` · 截止 ${fmtBJShort(a.deadline)}` : ""}</p>
              </div>
            ))}
            {!report.assignments?.length && <p className="py-5 text-center text-sm text-slate-400">暂无已发布的试卷任务。</p>}
          </div>
        </section>

        {/* 最近作答 */}
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-black">最近作答</h2>
          <div className="mt-3 space-y-2">
            {(report.records || []).map((r: any) => (
              <div key={r.id} className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-2 text-sm last:border-0">
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${r.correct ? "bg-emerald-100 text-emerald-600" : "bg-rose-50 text-rose-500"}`}>{r.correct ? "答对" : "待巩固"}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{r.title}</span>
                <span className="text-xs text-slate-400">{TYPE_LABEL[r.type] || r.type} · {r.knowledgePoint}</span>
                <span className="text-xs text-slate-400">{fmtBJShort(r.createdAt)}</span>
              </div>
            ))}
            {!report.records?.length && <p className="py-5 text-center text-sm text-slate-400">还没有作答记录。</p>}
          </div>
        </section>
        <p className="pb-5 text-center text-xs leading-5 text-slate-400">报告仅用于了解学习过程，请以鼓励陪伴为主。需要练习建议时，可联系任课老师。</p>
      </div>
    </main>
  );
}
