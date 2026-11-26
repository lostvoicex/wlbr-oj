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

export default function ParentReportPage() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<any>(null);

  async function load(reportCode = code) {
    const normalized = reportCode.trim().toUpperCase();
    if (!normalized) {
      setError("请输入老师发放的家长报告码");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await api<any>(`/api/parent/report?code=${encodeURIComponent(normalized)}`);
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

  if (!report) {
    return (
      <main className="min-h-screen bg-[#faf7f2] px-4 py-10">
        <div className="mx-auto max-w-md rounded-3xl bg-white p-7 shadow-[0_10px_30px_rgba(0,0,0,0.06)]">
          <div className="mb-5 flex justify-center"><BrandLogoFull height={52} /></div>
          <h1 className="text-center text-2xl font-black text-slate-800">家长成长报告</h1>
          <p className="mt-2 text-center text-sm leading-6 text-slate-500">
            输入老师为每位学生单独发放的报告码，即可查看孩子的学习进度。报告为只读，不会影响学生账号。
          </p>
          <label className="mt-6 block text-sm font-bold text-slate-600" htmlFor="parent-code">家长报告码</label>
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
          <div className="mt-5 flex items-center justify-between text-sm text-slate-400">
            <Link href="/" className="hover:text-slate-600">学生入口</Link>
            <span>报告码可在老师工作台获取</span>
          </div>
        </div>
      </main>
    );
  }

  const summary = report.summary || {};
  return (
    <main className="min-h-screen bg-[#faf7f2] px-4 py-5 text-slate-800">
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white p-5 shadow-sm">
          <div>
            <BrandLogoFull height={40} />
            <h1 className="mt-3 text-2xl font-black">{report.student.name} 的成长报告</h1>
            <p className="mt-1 text-sm text-slate-500">{report.student.className} · 数据更新至 {fmtBJShort(report.generatedAt)}</p>
          </div>
          <button onClick={() => setReport(null)} className="min-h-11 rounded-full border border-slate-200 px-4 text-sm font-bold text-slate-500">切换报告码</button>
        </header>

        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["累计作答", `${summary.total || 0} 次`, "text-indigo-500"],
            ["答对", `${summary.correct || 0} 次`, "text-emerald-600"],
            ["累计正确率", `${summary.total ? Math.round((summary.correct / summary.total) * 100) : 0}%`, "text-[#ff7a45]"],
            ["已掌握题", `${summary.done || 0} 道`, "text-sky-600"],
          ].map(([label, value, color]) => (
            <div key={label} className="rounded-2xl bg-white p-4 text-center shadow-sm">
              <p className="text-xs text-slate-400">{label}</p>
              <p className={`mt-1 text-2xl font-black ${color}`}>{value}</p>
            </div>
          ))}
        </section>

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
