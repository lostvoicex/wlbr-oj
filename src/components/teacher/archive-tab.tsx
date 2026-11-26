"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { fmtBJDate } from "@/lib/utils";

const TYPE_LABEL: Record<string, string> = { choice: "单选", multi: "多选", judge: "判断", program: "编程" };

function token() {
  try {
    return JSON.parse(localStorage.getItem("oj_teacher") || "{}").token || "";
  } catch {
    return "";
  }
}
async function tapi<T = any>(url: string, options: RequestInit = {}) {
  return api<T>(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-teacher-token": token(),
      ...(options.headers || {}),
    },
  });
}

type DayBlock = {
  date: string;
  questions: any[];
  assignments: any[];
};

export function ArchiveTab() {
  const [days, setDays] = useState<DayBlock[]>([]);
  const [loadErr, setLoadErr] = useState("");
  const [retry, setRetry] = useState(0);
  const [clsFilter, setClsFilter] = useState("all");
  const [classes, setClasses] = useState<any[]>([]);

  function load() {
    setLoadErr("");
    tapi<any>("/api/teacher/archive").then((d) => {
      const gen: any[] = d?.generated || [];
      const asg: any[] = d?.assignments || [];
      const map = new Map<string, DayBlock>();
      for (const q of gen) {
        const k = fmtBJDate(q.created_at);
        if (!k) continue;
        if (!map.has(k)) map.set(k, { date: k, questions: [], assignments: [] });
        map.get(k)!.questions.push(q);
      }
      for (const a of asg) {
        const k = fmtBJDate(a.created_at);
        if (!k) continue;
        if (!map.has(k)) map.set(k, { date: k, questions: [], assignments: [] });
        map.get(k)!.assignments.push(a);
      }
      setDays(
        Array.from(map.values()).sort((x, y) => y.date.localeCompare(x.date)),
      );
    }).catch((e: any) => setLoadErr(e?.message || "加载失败"));
  }
  useEffect(() => {
    load();
    tapi<any>("/api/teacher/classes").then((d) => setClasses(d.classes || []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retry]);

  // 日期倒序分组
  const grouped: DayBlock[] = [];
  for (const d of days) {
    let g: DayBlock | undefined;
    const hasQ = d.questions && d.questions.length;
    const clsMatch =
      clsFilter === "all" ||
      (d.assignments || []).some((a) => a.class_id === Number(clsFilter));
    // 仅当题目命中或布置任务命中班级时才保留本日
    const show =
      (hasQ ? true : false) ||
      (clsMatch && (d.assignments || []).length);
    if (!show) continue;
    g = grouped.find((x) => x.date === d.date);
    if (!g) {
      g = { date: d.date, questions: [], assignments: [] };
      grouped.push(g);
    }
    g.questions.push(...(d.questions || []));
    g.assignments.push(...(d.assignments || []));
  }

  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-black text-slate-800">
            🗂️ 教学记录 / 归档
          </h3>
          <select
            value={clsFilter}
            onChange={(e) => setClsFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
          >
            <option value="all">全部班级</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          按日期自动汇总每天 AI 出题/手动录题入库与布置任务，无需手动填写
        </p>
      </div>

      {loadErr && (
        <button
          onClick={() => setRetry((r) => r + 1)}
          className="mx-auto block rounded-2xl bg-indigo-500 px-6 py-3 font-bold text-white"
        >
          🌧️ 网络开小差啦，点我重试
        </button>
      )}

      {!loadErr && grouped.length === 0 && (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-400 shadow-sm">
          还没有教学记录。去「AI 出题」生成题目、给班级布置任务后，这里会自动归档。
        </div>
      )}

      <div className="space-y-4">
        {grouped.map((g) => (
          <div key={g.date} className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <span className="rounded-full bg-indigo-100 px-3 py-1 text-sm font-black text-indigo-600">
                {g.date}
              </span>
              {g.questions.length > 0 && (
                <span className="text-xs text-slate-500">
                  入库 {g.questions.length} 道：{' '}
                  {(["choice", "judge", "program"] as const)
                    .filter((t) => g.questions.some((q) => q.type === t))
                    .map((t) => `${TYPE_LABEL[t]}${g.questions.filter((q) => q.type === t).length}`)
                    .join("、")}
                </span>
              )}
            </div>

            {g.questions.length > 0 && (
              <div className="mb-3">
                <div className="mb-1 text-xs font-bold text-slate-400">
                  🤖 出题入库
                </div>
                <ul className="space-y-1">
                  {g.questions.map((q) => (
                    <li
                      key={q.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-sm"
                    >
                      <span className="rounded bg-blue-100 px-1.5 py-0.5 text-xs font-bold text-blue-600">
                        {TYPE_LABEL[q.type]}
                      </span>
                      <span>{q.title}</span>
                      <span className="text-xs text-slate-400">
                        · {q.language && q.language !== "both" ? q.language.toUpperCase() : "双语言"} · 难度{q.difficulty}
                      </span>
                      {q.exam_ref && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-600">
                          {q.exam_ref}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {g.assignments.length > 0 && (
              <div>
                <div className="mb-1 text-xs font-bold text-slate-400">
                  📌 布置任务
                </div>
                <ul className="space-y-1">
                  {g.assignments.map((a) => (
                    <li
                      key={a.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg bg-orange-50 px-3 py-1.5 text-sm"
                    >
                      <span className="font-bold text-slate-700">
                        → {a.className}
                      </span>
                      <span>{a.title}</span>
                      <span className="text-xs text-slate-400">
                        · {a.item_count} 题
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                          a.donePercent >= 100
                            ? "bg-green-100 text-green-600"
                            : "bg-amber-100 text-amber-600"
                        }`}
                      >
                        完成率 {a.donePercent}%（{a.studentCount} 人）
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}