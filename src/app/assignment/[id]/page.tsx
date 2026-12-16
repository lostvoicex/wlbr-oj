"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { useStudent } from "@/hooks/use-student";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
import { Markdown } from "@/components/markdown";
import { CodeEditor } from "@/components/code-editor";
import { AiTutor } from "@/components/ai-tutor";
import { fmtBJShort } from "@/lib/utils";
import { formatObjectiveAnswer } from "@/lib/answers";

type PaperQ = {
  id: number;
  type: string;
  language: string;
  knowledge_point: string;
  difficulty: number;
  title: string;
  stem: string;
  options: string[];
  analysis: string;
  exam_ref: string;
  solved: boolean;
};

export default function AssignmentExamPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const { student: st, ready } = useStudent();
  const [aid, setAid] = useState<number>(0);
  const [assign, setAssign] = useState<any>(null);
  const [questions, setQuestions] = useState<PaperQ[]>([]);
  const [idx, setIdx] = useState(0);
  const [loadErr, setLoadErr] = useState("");
  const [showOverview, setShowOverview] = useState(false);

  // 作答状态（按键题目 id 缓存）
  const [pick, setPick] = useState<Record<number, string>>({});
  const [multiPick, setMultiPick] = useState<Record<number, string[]>>({});
  const [code, setCode] = useState<Record<number, string>>({});
  const [lang, setLang] = useState<Record<number, string>>({});
  const [stdinInput, setStdinInput] = useState<Record<number, string>>({});
  const [sub, setSub] = useState<Record<number, any>>({});
  const [solved, setSolved] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState(false);

  // 标准输入手动运行（试卷模式）
  const [runRes, setRunRes] = useState<{
    stdout?: string;
    stderr?: string;
    detail?: string;
    timeUsedMs?: number;
  } | null>(null);
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    if (!st || !aid) return;
    setLoadErr("");
    try {
      const d = await api<any>(
        `/api/student/assignments/${aid}?studentId=${st.id}`,
      );
      if (!d.ok) throw new Error(d.error || "加载失败");
      setAssign(d.assignment);
      setQuestions(d.assignment.questions || []);
      const sv: Record<number, boolean> = {};
      (d.assignment.questions || []).forEach((q: PaperQ) => {
        sv[q.id] = !!q.solved;
      });
      setSolved(sv);
    } catch (e: any) {
      setLoadErr(e?.message || "网络开小差啦，点我重试");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st, aid]);

  useEffect(() => {
    // 身份确认加载完成后，确实未登录才跳转（杜绝首帧 null 抢跑）
    if (ready && !st) router.replace("/");
  }, [st, ready, router]);

  useEffect(() => {
    (async () => {
      const id = Number((await params).id || "0");
      setAid(id);
    })();
  }, [params]);

  useEffect(() => {
    if (aid) load();
  }, [aid, load]);

  // P1-6: 进度保存到 localStorage，刷新不丢
  const saveKey = aid && st ? `oj_assign_${aid}_${st.id}` : "";
  useEffect(() => {
    if (!saveKey) return;
    try {
      const data = { pick, multiPick, code, lang, stdinInput, idx, solved };
      localStorage.setItem(saveKey, JSON.stringify(data));
    } catch {}
  }, [saveKey, pick, multiPick, code, lang, stdinInput, idx, solved]);

  useEffect(() => {
    if (!saveKey) return;
    try {
      const raw = localStorage.getItem(saveKey);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.pick) setPick(data.pick);
      if (data.multiPick) setMultiPick(data.multiPick);
      if (data.code) setCode(data.code);
      if (data.lang) setLang(data.lang);
      if (data.stdinInput) setStdinInput(data.stdinInput);
      if (typeof data.idx === "number") setIdx(data.idx);
      if (data.solved) setSolved(data.solved);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveKey]);

  if (!ready)
    return (
      <main className="min-h-screen bg-slate-50 p-6 text-center text-slate-400">
        身份确认中…
      </main>
    );

  if (!st)
    return (
      <main className="min-h-screen bg-slate-50 p-6 text-center text-slate-400">
        跳转中…
      </main>
    );

  const cur = questions[idx];
  const curLang = lang[cur?.id] || cur?.language || "cpp";
  const doneCount = questions.filter((q) => solved[q.id]).length;

  async function submitAnswer() {
    if (!st || !cur || busy) return;
    if (cur.type === "choice" || cur.type === "multi" || cur.type === "judge") {
      const answer = cur.type === "multi" ? (multiPick[cur.id] || []).slice().sort() : pick[cur.id];
      if (!answer || (Array.isArray(answer) && answer.length === 0)) return;
      setBusy(true);
      try {
        const d = await api<any>(`/api/question/choice`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: st.id,
            questionId: cur.id,
            answer,
            assignmentId: aid,
          }),
        });
        setSub((m) => ({ ...m, [cur.id]: d }));
        if (d.ok && d.correct) setSolved((m) => ({ ...m, [cur.id]: true }));
      } catch (e: any) {
        setSub((m) => ({ ...m, [cur.id]: { ok: false, error: e?.message } }));
      } finally {
        setBusy(false);
      }
    } else {
      const c = code[cur.id] ?? "";
      if (!c.trim()) return;
      setBusy(true);
      try {
        const d = await api<any>(`/api/question/program`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: st.id,
            questionId: cur.id,
            code: c,
            language: curLang,
            assignmentId: aid,
          }),
        });
        setSub((m) => ({ ...m, [cur.id]: d }));
        if (d.ok && d.status === "AC") setSolved((m) => ({ ...m, [cur.id]: true }));
      } catch (e: any) {
        setSub((m) => ({ ...m, [cur.id]: { ok: false, error: e?.message } }));
      } finally {
        setBusy(false);
      }
    }
  }

  // 标准输入手动运行（试卷模式）
  async function runOnce() {
    if (!st || !cur || running) return;
    const c = code[cur.id] ?? "";
    if (!c.trim()) return;
    setRunning(true);
    setRunRes(null);
    try {
      const d = await api<any>(`/api/question/program/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: st.id,
          questionId: cur.id,
          code: c,
          language: curLang,
          stdin: stdinInput[cur.id] ?? "",
        }),
      });
      setRunRes({
        stdout: d.stdout,
        stderr: d.stderr,
        detail: d.detail,
        timeUsedMs: d.timeUsedMs,
      });
    } catch (e: any) {
      setRunRes({ stderr: e?.message || "运行失败，请重试" });
    } finally {
      setRunning(false);
    }
  }

  function goto(i: number) {
    const n = questions.length;
    if (i < 0 || i >= n) return;
    setIdx(i);
    setShowOverview(false);
  }

  if (loadErr)
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <button
          onClick={() => load()}
          className="mx-auto block rounded-2xl bg-indigo-500 px-6 py-3 font-bold text-white shadow"
        >
          🌧️ 网络开小差啦，点我重试
        </button>
        <p className="mt-2 text-center text-sm text-slate-400">{loadErr}</p>
      </main>
    );

  if (!assign)
    return (
      <main className="min-h-screen bg-slate-50 p-6 text-center text-slate-400">
        加载中…
      </main>
    );

  const stMap: Record<string, { txt: string; cls: string }> = {
    未开始: { txt: "未坑", cls: "bg-slate-200 text-slate-500" },
    做对: { txt: "✓", cls: "bg-green-500 text-white" },
    做错: { txt: "✗", cls: "bg-red-400 text-white" },
  };

  const isLast = idx === questions.length - 1;

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="bg-gradient-to-r from-indigo-500 to-violet-500 px-5 py-3 text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push("/student")}
              className="rounded-full bg-white/20 px-3 py-1 text-sm font-bold hover:bg-white/30"
            >
              ← 返回
            </button>
            <BrandLogo size={34} variant="white" />
            <div>
              <div className="text-[11px] font-bold leading-tight text-white/70">
                {BRAND_NAME}
              </div>
              <div className="text-lg font-black leading-tight">
                📄 {assign.title}
              </div>
            </div>
          </div>
          <div className="text-right text-sm font-bold">
            <div>
              完成 {doneCount}/{questions.length}
            </div>
            <button
              onClick={() => setShowOverview(true)}
              className="mt-1 rounded-full bg-white/20 px-3 py-0.5 text-xs hover:bg-white/30"
            >
              整卷情况
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-4">
        {/* 卷首信息 */}
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-bold text-slate-600 shadow-sm">
          <span>班级：{assign.className}</span>
          <span className="text-slate-300">·</span>
          <span>共 {questions.length} 题</span>
          {assign.deadline && (
            <>
              <span className="text-slate-300">·</span>
              <span className="text-rose-500">
                截止 {fmtBJShort(assign.deadline)}
              </span>
            </>
          )}
        </div>

        {/* 题号导航条 */}
        <div className="mb-4 flex flex-wrap gap-2">
          {questions.map((q, i) => {
            const stcl = solved[q.id]
              ? stMap["做对"].cls
              : sub[q.id] && !sub[q.id].correct
                ? stMap["做错"].cls
                : "bg-white text-slate-400 border border-slate-200";
            return (
              <button
                key={q.id}
                onClick={() => goto(i)}
                className={`flex h-11 w-11 items-center justify-center rounded-2xl text-base font-black transition hover:scale-105 ${stcl} ${
                  i === idx ? "ring-2 ring-indigo-500 ring-offset-2" : ""
                }`}
              >
                {solved[q.id]
                  ? "✓"
                  : sub[q.id] && !sub[q.id].correct
                    ? "✗"
                    : i + 1}
              </button>
            );
          })}
        </div>

        {!cur ? (
          <div className="rounded-3xl bg-white p-8 text-center text-slate-400 shadow-sm">
            本任务暂无题目
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-5">
            {/* 题面 */}
            <div className="rounded-3xl bg-white p-5 shadow-sm lg:col-span-3">
              {cur.exam_ref && (
                <div className="mb-2 inline-block rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-600">
                  🏅 {cur.exam_ref}
                </div>
              )}
              <div className="flex items-center gap-2">
                {cur.type === "choice" && (
                  <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-600">
                    单选
                  </span>
                )}
                {cur.type === "multi" && (
                  <span className="rounded-full bg-cyan-100 px-2.5 py-0.5 text-xs font-bold text-cyan-700">多选</span>
                )}
                {cur.type === "judge" && (
                  <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-bold text-purple-600">
                    判断
                  </span>
                )}
                {cur.type === "program" && (
                  <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-bold text-green-600">
                    编程
                  </span>
                )}
                <span className="text-xs text-slate-400">
                  难度{'★'.repeat(Math.max(1, cur.difficulty))}
                </span>
              </div>
              <h2 className="mt-2 text-lg font-black text-slate-800">
                {idx + 1}. {cur.title}
              </h2>
              <div className="prose mt-3 text-sm leading-relaxed text-slate-700">
                <Markdown source={cur.stem} />
              </div>
            </div>

            {/* 作答区 */}
            <div className="rounded-3xl bg-white p-5 shadow-sm lg:col-span-2">
              {cur.type === "choice" && (
                <div className="space-y-3">
                  {(cur.options || []).map((opt, i) => {
                    const letter = String.fromCharCode(65 + i);
                    const sel = pick[cur.id] === letter;
                    // correctAnswer 可能是字母(A) 或选项文本，两种都匹配
                    const correctRaw = String(sub[cur.id]?.correctAnswer || "").trim().toUpperCase();
                    const isCorrectOpt = correctRaw === letter ||
                      correctRaw === String(opt).trim().toUpperCase();
                    const isRight =
                      isCorrectOpt ||
                      (sub[cur.id]?.solved && sel);
                    const wrongSel =
                      sel && sub[cur.id] && !sub[cur.id].correct;
                    return (
                      <button
                        key={letter}
                        disabled={!!sub[cur.id]?.ok}
                        onClick={() =>
                          setPick((m) => ({ ...m, [cur.id]: letter }))
                        }
                        className={`flex w-full items-start gap-3 rounded-2xl border-2 px-4 py-3 text-left text-sm transition ${
                          wrongSel
                            ? "border-red-400 bg-red-50"
                            : isRight && sub[cur.id]?.ok
                              ? "border-green-400 bg-green-50"
                              : sel
                                ? "border-indigo-500 bg-indigo-50"
                                : "border-slate-200 hover:border-indigo-300"
                        }`}
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 font-black text-slate-600">
                          {letter}
                        </span>
                        <span className="whitespace-pre-wrap break-words pt-0.5">
                          {opt}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {cur.type === "multi" && (
                <div className="space-y-3">
                  <p className="rounded-xl bg-cyan-50 px-3 py-2 text-xs font-semibold text-cyan-800">请选择所有正确选项，全部选对才得分。</p>
                  {(cur.options || []).map((opt, i) => {
                    const letter = String.fromCharCode(65 + i);
                    const selected = (multiPick[cur.id] || []).includes(letter);
                    // correctAnswer 可能是 "A,C" 或 "选项1|选项2"，需统一转为字母匹配
                    const rawAns = String(sub[cur.id]?.correctAnswer || "");
                    let answerKey: string[] = [];
                    if (/^[A-Z](,[A-Z])*$/.test(rawAns.toUpperCase().replace(/\s/g, ""))) {
                      // 已经是字母格式 A,C
                      answerKey = rawAns.toUpperCase().replace(/\s/g, "").split(",").filter(Boolean);
                    } else {
                      // 文本格式，匹配 options 转字母
                      const parts = rawAns.split(/[,，、|]/).map(s => s.trim().toUpperCase()).filter(Boolean);
                      answerKey = (cur.options || []).map((o, idx) => parts.includes(String(o).trim().toUpperCase()) ? String.fromCharCode(65 + idx) : null).filter(Boolean) as string[];
                    }
                    const isAnswer = answerKey.includes(letter);
                    const wrongSelected = selected && sub[cur.id]?.ok && !sub[cur.id]?.correct && !isAnswer;
                    return <button key={letter} type="button" disabled={!!sub[cur.id]?.ok}
                      onClick={() => setMultiPick((old) => {
                        const current = old[cur.id] || [];
                        return { ...old, [cur.id]: current.includes(letter) ? current.filter((v) => v !== letter) : [...current, letter].sort() };
                      })}
                      className={`flex w-full items-start gap-3 rounded-2xl border-2 px-4 py-3 text-left text-sm transition ${wrongSelected
                        ? "border-red-400 bg-red-50" : isAnswer && sub[cur.id]?.ok ? "border-green-400 bg-green-50"
                          : selected ? "border-indigo-500 bg-indigo-50" : "border-slate-200 hover:border-indigo-300"}`}>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center">
                        <span className={`flex h-6 w-6 items-center justify-center rounded-md border-2 transition ${selected || (sub[cur.id]?.ok && isAnswer) ? "border-indigo-500 bg-indigo-500 text-white" : wrongSelected ? "border-red-400 bg-red-400 text-white" : "border-slate-300 bg-white"}`}>
                          {(selected || (sub[cur.id]?.ok && isAnswer) || wrongSelected) && <svg viewBox="0 0 20 20" className="h-4 w-4 fill-current"><path d="M16.7 5.3a1 1 0 0 1 0 1.4l-7 7a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.8 6.3-6.3a1 1 0 0 1 1.4 0z"/></svg>}
                        </span>
                      </span>
                      <span className="whitespace-pre-wrap break-words pt-0.5"><span className="mr-1.5 font-bold text-slate-500">{letter}.</span>{opt}</span>
                    </button>;
                  })}
                  <p className="text-xs text-slate-400">已选 {(multiPick[cur.id] || []).length} 项，提交后本题答案锁定。</p>
                </div>
              )}

              {cur.type === "judge" && (
                <div className="space-y-3">
                  {["true", "false"].map((value, i) => {
                    const txt = i === 0 ? "✅ 正确" : "❌ 错误";
                    const sel = pick[cur.id] === value;
                    return (
                      <button
                        key={value}
                        disabled={!!sub[cur.id]?.ok}
                        onClick={() =>
                          setPick((m) => ({ ...m, [cur.id]: value }))
                        }
                        className={`w-full rounded-2xl border-2 px-4 py-3 text-left text-sm font-bold transition ${
                          sel
                            ? "border-indigo-500 bg-indigo-50"
                            : "border-slate-200 hover:border-indigo-300"
                        }`}
                      >
                        {txt}
                      </button>
                    );
                  })}
                  <p className="text-xs text-slate-400">选择“正确”或“错误”，提交后查看解析。</p>
                </div>
              )}

              {cur.type === "program" && (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-600">
                      编写代码
                    </span>
                    <div className="flex gap-1 rounded-full bg-slate-100 p-1">
                      {(cur.language === "both"
                        ? ["cpp", "python"]
                        : [cur.language]
                      ).map((lg) => (
                        <button
                          key={lg}
                          onClick={() =>
                            setLang((m) => ({ ...m, [cur.id]: lg }))
                          }
                          className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                            curLang === lg
                              ? "bg-indigo-500 text-white"
                              : "text-slate-500"
                          }`}
                        >
                          {lg === "cpp" ? "C++" : "Python"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="h-72 overflow-hidden rounded-2xl shadow-sm">
                    <CodeEditor
                      value={
                        code[cur.id] ??
                        (curLang === "python"
                          ? "# -*- coding: utf-8 -*-\n# 在这里写你的代码\n"
                          : "")
                      }
                      onChange={(v) =>
                        setCode((m) => ({ ...m, [cur.id]: v }))
                      }
                      language={curLang}
                    />
                  </div>
                  <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold text-slate-600">
                        ⌨️ 试跑数据（程序里读入的内容）
                      </p>
                      <button
                        onClick={runOnce}
                        disabled={running}
                        className="rounded-xl bg-sky-500 px-4 py-1.5 text-sm font-black text-white shadow-sm transition hover:bg-sky-600 disabled:opacity-50"
                      >
                        {running ? "运行中…" : "▶ 运行看看"}
                      </button>
                    </div>
                    <textarea
                      value={stdinInput[cur.id] ?? ""}
                      onChange={(e) =>
                        setStdinInput((m) => ({
                          ...m,
                          [cur.id]: e.target.value,
                        }))
                      }
                      placeholder="在这里输入数据，比如：5 3（每行一个数据）"
                      rows={2}
                      className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-2 font-mono text-sm text-slate-800 outline-none focus:border-sky-400"
                    />
                    {runRes && (
                      <div className="mt-2 rounded-xl bg-slate-900 p-3 font-mono text-xs text-slate-100 whitespace-pre-wrap">
                        {runRes.detail && (
                          <p className="mb-1 text-amber-300">{runRes.detail}</p>
                        )}
                        {runRes.stdout ? (
                          <p>
                            <span className="text-emerald-400">输出：</span>
                            {runRes.stdout}
                          </p>
                        ) : (
                          !runRes.detail && (
                            <p className="text-slate-400">（没有输出）</p>
                          )
                        )}
                        {runRes.stderr && (
                          <p>
                            <span className="text-rose-400">报错：</span>
                            {runRes.stderr}
                          </p>
                        )}
                        {typeof runRes.timeUsedMs === "number" && (
                          <p className="pt-1 text-slate-500">
                            用时 {(runRes.timeUsedMs / 1000).toFixed(3)} 秒
                          </p>
                        )}
                      </div>
                    )}
                    <p className="mt-2 text-xs text-slate-400">
                      「运行看看」只帮你试跑数据、看输出；判对错要点下面的「提交本题」（用题目里的隐藏测试数据）。
                    </p>
                  </div>
                </div>
              )}

              <button
                onClick={submitAnswer}
                disabled={busy || (cur.type !== "program" && !!sub[cur.id]?.ok) || (cur.type === "multi" && (multiPick[cur.id] || []).length === 0)}
                className={`mt-4 w-full rounded-2xl py-3 text-base font-black text-white shadow transition disabled:opacity-50 ${
                  busy
                    ? "bg-slate-300"
                    : "bg-indigo-500 hover:bg-indigo-600"
                }`}
              >
                {busy ? "判题中…" : "提交本题"}
              </button>

              {sub[cur.id] && (
                <div
                  className={`mt-3 rounded-2xl p-4 text-sm ${
                    sub[cur.id].ok && sub[cur.id].correct
                      ? "bg-green-50 text-green-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {sub[cur.id].ok ? (
                    <>
                      <div className="font-black">
                        {sub[cur.id].status === "AC"
                          ? "太棒了！全部用例通过 🎉"
                          : sub[cur.id].correct
                            ? "回答正确 🎉"
                            : "再想想看，差一点点啦～"}
                      </div>
                      {sub[cur.id].analysis && (
                        <div className="mt-1 whitespace-pre-wrap leading-relaxed">
                          💡 {sub[cur.id].analysis}
                        </div>
                      )}
                      {sub[cur.id].correctAnswer && (
                        <div className="mt-1 font-bold">
                          正确答案：{(() => {
                            const ans = String(sub[cur.id].correctAnswer);
                            if (cur.type === "judge") {
                              return ["true", "正确", "对"].includes(ans) ? "正确" : "错误";
                            }
                            if (cur.type === "choice") {
                              // 如果是字母，转为选项文本
                              if (/^[A-Z]$/i.test(ans.trim()) && cur.options) {
                                const idx = ans.trim().toUpperCase().charCodeAt(0) - 65;
                                return idx < cur.options.length ? cur.options[idx] : ans;
                              }
                              return ans;
                            }
                            if (cur.type === "multi") {
                              // 如果是 "A,C" 格式，转为选项文本
                              if (/^[A-Z](,[A-Z])*$/.test(ans.replace(/\s/g, "").toUpperCase())) {
                                return ans.split(/[,，、|]/).map((a: string) => {
                                  const idx = a.trim().toUpperCase().charCodeAt(0) - 65;
                                  return cur.options && idx < cur.options.length ? cur.options[idx] : a;
                                }).join("、");
                              }
                              return formatObjectiveAnswer(cur.type, ans);
                            }
                            return ans;
                          })()}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-rose-500">
                      提交失败：{sub[cur.id].error || "未知错误"}
                    </div>
                  )}
                  {sub[cur.id].detail && (
                    <div className="mt-2 max-h-40 whitespace-pre-wrap rounded-lg bg-black/85 p-2 font-mono text-xs text-slate-100">
                      {sub[cur.id].detail}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 底部预留空隙（被固定导航条覆盖） */}
        <div className="h-24"></div>
      </div>

      {/* 底部固定 上一题/下一题 导航条 */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-5 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <button
            onClick={() => goto(idx - 1)}
            disabled={idx === 0}
            className="rounded-2xl bg-slate-100 px-5 py-3 text-base font-black text-slate-600 shadow-sm transition hover:-translate-y-0.5 disabled:opacity-40"
          >
            ⬅️ 上一题
          </button>
          <span className="text-sm font-bold text-slate-400">
            {idx + 1} / {questions.length}
          </span>
          {isLast && solved[cur.id] ? (
            <button
              onClick={() => setShowOverview(true)}
              className="flex-1 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-6 py-3 text-lg font-black text-white shadow transition hover:-translate-y-0.5"
            >
              🎉 整卷完成！
            </button>
          ) : (
            <button
              onClick={() => (isLast ? setShowOverview(true) : goto(idx + 1))}
              className={`flex-1 rounded-2xl px-6 py-3 text-lg font-black text-white shadow transition hover:-translate-y-0.5 ${
                idx === questions.length - 1
                  ? "bg-amber-400"
                  : solved[cur.id]
                    ? "bg-green-500"
                    : "bg-indigo-500"
              }`}
            >
              {isLast
                ? "🎉 整卷完成！"
                : solved[cur.id]
                  ? "下一题 →"
                  : "下一题 →"}
            </button>
          )}
        </div>
      </div>

      {/* 整卷完成情况弹窗 */}
      {showOverview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowOverview(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-1 text-lg font-black text-slate-800">
              📋 整卷完成情况
            </h3>
            <p className="mb-4 text-xs text-slate-400">
              已完成 {doneCount} / {questions.length} 题
            </p>
            <div className="grid grid-cols-4 gap-2">
              {questions.map((q, i) => {
                const stcl = solved[q.id]
                  ? "bg-green-500 text-white"
                  : sub[q.id] && !sub[q.id].correct
                    ? "bg-red-400 text-white"
                    : "bg-slate-100 text-slate-400";
                return (
                  <button
                    key={q.id}
                    onClick={() => {
                      goto(i);
                      setShowOverview(false);
                    }}
                    className={`flex h-12 items-center justify-center rounded-2xl text-base font-black ${stcl}`}
                  >
                    {solved[q.id] ? "✓" : i + 1}
                  </button>
                );
              })}
            </div>
            {doneCount === questions.length && questions.length > 0 && (
              <button
                onClick={() => router.push("/student")}
                className="mt-5 w-full rounded-2xl bg-green-500 py-3 font-black text-white"
              >
                🎉 全部完成，回首页
              </button>
            )}
          </div>
        </div>
      )}

      {/* AI 助教：当前题作答后悬浮入口 */}
      {st && cur && (
        <AiTutor
          studentId={st.id}
          questionId={cur.id}
          judgeResult={
            sub[cur.id]?.correct === true
              ? "AC"
              : sub[cur.id]?.status === "AC"
                ? "AC"
                : sub[cur.id]?.ok === false
                  ? undefined
                  : sub[cur.id]?.status
          }
          judgeDetail={
            typeof sub[cur.id]?.detail === "string" ? sub[cur.id].detail : undefined
          }
        />
      )}
    </main>
  );
}