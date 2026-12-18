"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { fmtBJ } from "@/lib/utils";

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

export function AssignBlock({
  clsId,
  onChanged,
}: {
  clsId: number;
  onChanged: () => void;
}) {
  const [tasks, setTasks] = useState<any[]>([]);
  const [banks, setBanks] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [publishAt, setPublishAt] = useState("");
  const [deadline, setDeadline] = useState("");
  const [sel, setSel] = useState<Record<number, boolean>>({});
  const [progressAid, setProgressAid] = useState<number>(0);
  const [progressRows, setProgressRows] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  // 体验2：选题筛选与快捷批量
  const [fType, setFType] = useState("all");
  const [fDiff, setFDiff] = useState("all");
  const [fLang, setFLang] = useState("all");
  const [fKp, setFKp] = useState("all");
  const [fExam, setFExam] = useState("all");
  const [fKw, setFKw] = useState("");
  const [newJobId, setNewJobId] = useState<number | null>(null);
  const [newIds, setNewIds] = useState<number[]>([]);
  const [loadingBank, setLoadingBank] = useState(false);
  const [kpOptions, setKpOptions] = useState<string[]>([]);
  const curFilter = () => ({
    type: fType,
    difficulty: fDiff,
    language: fLang,
    examRef: fExam,
    kp: fKp,
    keyword: fKw,
  });

  function load() {
    tapi(`/api/teacher/assignments?classId=${clsId}`).then((d) =>
      setTasks(d.assignments || []),
    );
  }
  useEffect(load, [clsId]);

  async function loadBank(filter: any = {}) {
    setLoadingBank(true);
    try {
      const p = new URLSearchParams();
      if (filter.type && filter.type !== "all") p.set("type", filter.type);
      if (filter.difficulty && filter.difficulty !== "all")
        p.set("difficulty", String(filter.difficulty));
      if (filter.language && filter.language !== "all") p.set("language", filter.language);
      if (filter.examRef && filter.examRef !== "all") p.set("examRef", filter.examRef);
      if (filter.kp && filter.kp !== "all") p.set("knowledge_point", filter.kp);
      if (filter.keyword && filter.keyword.trim()) p.set("q", filter.keyword.trim());
      const d = await tapi<any>(`/api/teacher/questions?${p.toString()}`);
      const questions = d.questions || [];
      setBanks(questions);
      if (!filter.kp || filter.kp === "all") {
        setKpOptions((old) => Array.from(new Set([...old, ...questions.map((q: any) => q.knowledge_point).filter(Boolean)])).sort() as string[]);
      }
    } finally {
      setLoadingBank(false);
    }
  }
  async function openCreate() {
    setShowCreate(true);
    setSel({});
    setPublishAt("");
    setDeadline("");
    setTitle("");
    setFType("all"); setFDiff("all"); setFLang("all"); setFKp("all"); setFExam("all"); setFKw("");
    // 查询最近一次出题任务（用于「本次新题」快捷批量）
    const st = await tapi<any>("/api/teacher/generate/status").catch(() => null);
    const jid = st?.job?.id || null;
    setNewJobId(jid);
    if (jid) {
      const nd = await tapi<any>(`/api/teacher/questions?jobId=${jid}`).catch(() => null);
      setNewIds((nd?.questions || []).map((q: any) => q.id));
    } else setNewIds([]);
    if (!banks.length) await loadBank();
  }
  const isNew = (id: number) => newJobId && newIds.includes(id);
  const selCount = Object.values(sel).filter(Boolean).length;
  const selectAll = () => {
    const m = { ...sel };
    banks.forEach((q) => (m[q.id] = true));
    setSel(m);
  };
  const selectNew = () => {
    const m = { ...sel };
    banks.filter((q) => newIds.includes(q.id)).forEach((q) => (m[q.id] = true));
    setSel(m);
  };
  async function submit() {
    const qids = Object.keys(sel)
      .filter((k) => sel[Number(k)])
      .map(Number);
    if (!title.trim()) return alert("请填写任务名称");
    if (!qids.length) return alert("请至少选择一道题目");
    const d = await tapi<any>("/api/teacher/assignments", {
      method: "POST",
      body: JSON.stringify({
        classId: clsId,
        title: title.trim(),
        publishAt: publishAt || null,
        deadline: deadline || null,
        questionIds: qids,
      }),
    });
    if (!d.ok) return alert(d.error || "布置失败");
    setShowCreate(false);
    setMsg(publishAt ? "定时试卷已安排，学生将在发布时间后看到 √" : "整套试卷已发布 √");
    setTimeout(() => setMsg(""), 2500);
    load();
    onChanged();
  }
  async function openProgress(id: number) {
    setProgressAid(id);
    const d = await tapi<any>(`/api/teacher/assignments/${id}/progress`);
    setProgressRows(d.students || []);
  }
  async function endTask(id: number, ended: boolean) {
    await tapi(`/api/teacher/assignments/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ ended }),
    });
    load();
  }
  async function publishNow(id: number) {
    await tapi(`/api/teacher/assignments/${id}`, { method: "PATCH", body: JSON.stringify({ publishNow: true }) });
    setMsg("试卷已立即发布 √");
    load();
  }
  async function delTask(id: number) {
    if (!confirm("确定删除这个任务吗？")) return;
    await tapi(`/api/teacher/assignments/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
      <div className="mb-2 flex items-center justify-between">
        <h4 className="text-sm font-black text-slate-700">📌 班级任务</h4>
        <button
          onClick={openCreate}
          className="rounded-lg bg-orange-400 px-3 py-1 text-xs font-black text-white hover:bg-orange-500"
        >
          ＋ 布置任务
        </button>
      </div>
      {msg && <p className="mb-2 text-sm text-emerald-600">{msg}</p>}

      {tasks.length === 0 ? (
        <p className="py-3 text-center text-xs text-slate-400">
          还没有布置任务。点右上角「布置任务」给学生安排一套卷子吧～
        </p>
      ) : (
        <ul className="space-y-2">
          {tasks.map((t) => (
            <li
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm shadow-sm"
            >
              <div>
                <span className="font-bold text-slate-800">{t.title}</span>
                <span className="ml-2 text-xs text-slate-400">
                  {t.item_count} 题
                  {t.publishAt ? ` · ${t.scheduled ? "定时" : "发布于"} ${fmtBJ(t.publish_at)}` : ""}
                  {t.deadline ? ` · 截止 ${fmtBJ(t.deadline)}` : ""}
                </span>
                {t.scheduled && !t.ended && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700">待发布</span>}
                {t.ended && (
                  <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-xs text-slate-500">
                    已结束
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  onClick={() => openProgress(t.id)}
                  className="rounded bg-blue-100 px-2 py-1 font-bold text-blue-600 hover:bg-blue-200"
                >
                  完成情况
                </button>
                <button
                  onClick={() => endTask(t.id, !t.ended)}
                  className="rounded bg-slate-100 px-2 py-1 font-bold text-slate-600 hover:bg-slate-200"
                >
                  {t.ended ? "恢复" : "结束"}
                </button>
                <button
                  onClick={() => delTask(t.id)}
                  className="rounded bg-rose-50 px-2 py-1 font-bold text-rose-500 hover:bg-rose-100"
                >
                  删除
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* 布置任务弹窗 */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowCreate(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-black text-slate-800">📌 布置任务</h3>
            <label className="mt-3 block text-xs font-bold text-slate-500">
              任务名称
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="如：9月10日课堂闯关"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <label className="mt-3 block text-xs font-bold text-slate-500">发布时间（可留空，立即发布）</label>
            <input type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <p className="mt-1 text-xs text-slate-400">按北京时间执行；未到时间的试卷及其中私有题不会出现在学生端。</p>
            <label className="mt-3 block text-xs font-bold text-slate-500">
              截止时间（可留空）
            </label>
            <input
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <label className="mt-3 block text-xs font-bold text-slate-500">
              选择题目（已选 <span className="text-orange-500">{selCount}</span> 题）
            </label>

            {/* 已选 chips */}
            {selCount > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 rounded-xl bg-orange-50 p-2">
                {banks
                  .filter((q) => sel[q.id])
                  .map((q) => (
                    <span
                      key={q.id}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-slate-700 shadow-sm"
                    >
                      <span className="text-orange-500">Q{q.id}</span>{" "}
                      <span className="max-w-[10rem] truncate">{q.title}</span>
                      <button
                        onClick={() =>
                          setSel((m) => ({ ...m, [q.id]: false }))
                        }
                        className="ml-0.5 text-slate-400 hover:text-rose-500"
                        aria-label="移除"
                      >
                        ×
                      </button>
                    </span>
                  ))}
              </div>
            )}

            {/* 筛选栏 */}
            <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              <select
                value={fType}
                onChange={(e) => { setFType(e.target.value); loadBank({ ...curFilter(), type: e.target.value }); }}
                className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
              >
                <option value="all">全部题型</option>
                <option value="choice">单选</option>
                <option value="judge">判断</option>
                <option value="program">编程</option>
              </select>
              <select
                value={fDiff}
                onChange={(e) => { setFDiff(e.target.value); loadBank({ ...curFilter(), difficulty: e.target.value }); }}
                className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
              >
                <option value="all">全部难度</option>
                {[1, 2, 3, 4, 5].map((d) => (
                  <option key={d} value={d}>难度 {d}</option>
                ))}
              </select>
              <select
                value={fLang}
                onChange={(e) => { setFLang(e.target.value); loadBank({ ...curFilter(), language: e.target.value }); }}
                className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
              >
                <option value="all">全部语言</option>
                <option value="cpp">C++</option>
                <option value="python">Python</option>
              </select>
              <select
                value={fKp}
                onChange={(e) => { setFKp(e.target.value); loadBank({ ...curFilter(), keyword: fKw }); }}
                className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
              >
                <option value="all">全部知识点</option>
                {kpOptions.map((k) => (
                  <option key={k} value={k}>{k}</option>
                ))}
              </select>
              <select
                value={fExam}
                onChange={(e) => { setFExam(e.target.value); loadBank({ ...curFilter(), examRef: e.target.value }); }}
                className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
              >
                <option value="all">全部考级</option>
                <option value="GESP-C++">GESP-C++</option>
                <option value="GESP-Python">GESP-Python</option>
                <option value="CLE-C++">CLE-C++</option>
                <option value="CLE-Python">CLE-Python</option>
                <option value="none">无考级</option>
              </select>
              <input
                value={fKw}
                onChange={(e) => setFKw(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") loadBank({ ...curFilter(), keyword: fKw });
                }}
                placeholder="标题关键词"
                className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
              />
            </div>

            {/* 快捷批量 */}
            <div className="mt-2 flex flex-wrap gap-2">
              {newJobId ? (
                <button
                  onClick={selectNew}
                  className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-600 hover:bg-emerald-200"
                >
                  全选本次新题（{newIds.length} 道）
                </button>
              ) : null}
              <button
                onClick={selectAll}
                className="rounded-full bg-slate-200 px-3 py-1 text-xs font-black text-slate-600 hover:bg-slate-300"
              >
                全选筛选结果（{banks.length} 道）
              </button>
            </div>

            <div className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded-lg border border-slate-100 p-2">
              {loadingBank && (
                <p className="p-2 text-center text-xs text-slate-400">加载中…</p>
              )}
              {!loadingBank && banks.length === 0 && (
                <p className="p-2 text-center text-xs text-slate-400">
                  题库还没有题目，先去「AI 出题」生成几道吧
                </p>
              )}
              {banks.map((q) => (
                <label
                  key={q.id}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={!!sel[q.id]}
                    onChange={(e) =>
                      setSel((m) => ({ ...m, [q.id]: e.target.checked }))
                    }
                  />
                  <span className="rounded bg-blue-100 px-1.5 py-0.5 text-xs font-bold text-blue-600">
                    {TYPE_LABEL[q.type]}
                  </span>
                  <span className={`truncate ${isNew(q.id) ? "font-bold text-slate-800" : "text-slate-700"}`}>
                    {q.title}
                  </span>
                  {isNew(q.id) && (
                    <span className="ml-auto shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-black text-emerald-600">
                      NEW
                    </span>
                  )}
                </label>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <button
                onClick={submit}
                className="flex-1 rounded-xl bg-indigo-500 py-2.5 font-black text-white hover:bg-indigo-600"
              >
                {publishAt ? "保存定时发布" : "发布整套试卷"}
              </button>
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-xl bg-slate-100 px-4 py-2.5 font-bold text-slate-500"
              >
                取消
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 完成情况弹窗 */}
      {progressAid > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setProgressAid(0)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-black text-slate-800">👥 完成情况</h3>
            <p className="mb-3 text-xs text-slate-400">
              编程题需 AC 通过 / 选择判断答对，才算完成该题
            </p>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-400">
                  <th className="pb-2">学生</th>
                  <th className="pb-2">完成进度</th>
                  <th className="pb-2">完成率</th>
                </tr>
              </thead>
              <tbody>
                {progressRows.map((s) => (
                  <tr key={s.student_id} className="border-t border-slate-50">
                    <td className="py-2 font-bold text-slate-700">{s.name}</td>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={
                              s.done >= s.total && s.total > 0
                                ? "h-full bg-green-500"
                                : "h-full bg-indigo-500"
                            }
                            style={{ width: `${s.donePercent}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-500">
                          {s.done}/{s.total}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 font-bold text-slate-600">
                      {s.donePercent}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button
              onClick={() => setProgressAid(0)}
              className="mt-4 w-full rounded-xl bg-slate-100 py-2.5 font-bold text-slate-600"
            >
              关闭
            </button>
          </div>
        </div>
      )}
    </div>
  );
}