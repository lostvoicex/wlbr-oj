"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useStudent } from "@/hooks/use-student";
import { DIFF_LABELS, LANG_LABELS } from "@/lib/constants";
import { Markdown } from "@/components/markdown";
import { CodeEditor } from "@/components/code-editor";
import { AiTutor } from "@/components/ai-tutor";
import { api } from "@/lib/client";
import { FetchError } from "@/components/error-boundary";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
import { normalizeAnswer } from "@/lib/answers";

interface Q {
  id: number;
  type: string;
  language: string;
  knowledge_point: string;
  difficulty: number;
  title: string;
  stem: string;
  options: string[];
  correctAnswer: string;
  analysis: string;
  test_cases: { input: string; output: string }[];
  time_limit_ms: number;
  memory_limit_mb: number;
  solved: boolean;
  exam_ref?: string;
}

const CELEB = ["🎉 太棒了！", "🌟 你就是小天才！", "🚀 又闯过一关！", "🌈 好厉害！"];

export default function AnswerPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const router = useRouter();
  const { student, ready } = useStudent();
  const [q, setQ] = useState<Q | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [multiChosen, setMultiChosen] = useState<string[]>([]);
  const [correctKey, setCorrectKey] = useState("");
  const [correct, setCorrect] = useState<boolean | null>(null);
  const [celeb, setCeleb] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const [notVisible, setNotVisible] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [code, setCode] = useState("");
  const [lang, setLangState] = useState<"cpp" | "python">("cpp");
  const [judging, setJudging] = useState(false);

  // 标准输入框手动运行：让孩子直观看到 cin>>/input() 的数据从哪来
  const [stdin, setStdin] = useState("");
  const [running, setRunning] = useState(false);
  const [runRes, setRunRes] = useState<{
    stdout?: string;
    stderr?: string;
    detail?: string;
    timeUsedMs?: number;
  } | null>(null);

  // 语言选择持久化：进编程题时恢复上次选择，避免 Python 代码被当 C++ 编译
  useEffect(() => {
    if (q?.type !== "program") return;
    // python-only 题默认 python；cpp-only 默认 cpp；both 优先上次选择
    if (q.language === "python") {
      setLangState("python");
    } else if (q.language === "cpp") {
      setLangState("cpp");
    } else {
      try {
        const saved = window.localStorage.getItem("oj_lang");
        if (saved === "python" || saved === "cpp") setLangState(saved);
      } catch {
        /* localStorage 不可用时忽略 */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.id, q?.type, q?.language]);

  function setLang(l: "cpp" | "python") {
    setLangState(l);
    try {
      window.localStorage.setItem("oj_lang", l);
    } catch {
      /* ignore */
    }
  }

  const [judge, setJudge] = useState<{
    raw: string;
    correct: boolean;
    message: string;
    detail?: string;
    timeUsedMs?: number;
    showAnalysis: boolean;
    analysis?: string;
  } | null>(null);

  // 连做：读取列表页存下的有序题目 id，计算上一题/下一题
  const [order, setOrder] = useState<number[]>([]);
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem("oj_q_order");
      const arr: number[] = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr) && arr.length) setOrder(arr);
    } catch {
      /* ignore */
    }
  }, []);
  const idx = order.indexOf(id);
  const prevId = idx > 0 ? order[idx - 1] : null;
  const nextId = idx >= 0 && idx < order.length - 1 ? order[idx + 1] : null;

  useEffect(() => {
    if (!ready) return;
    if (!student) {
      router.replace("/");
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadErr("");
      setNotVisible(false);
      try {
        const d = await api<{ ok: boolean; question?: Q }>(
          `/api/question?id=${id}&studentId=${student.id}`,
        );
        if (cancelled) return;
        if (d.ok && d.question) setQ(d.question);
        else router.replace("/student");
      } catch (e: any) {
        if (cancelled) return;
        // 题目未开放（private 且不在该生任何任务里）→ 友好提示，不裸奔、不当网络错误
        if (e?.status === 403) {
          setNotVisible(true);
        } else {
          setLoadErr(e?.message || "加载失败，请重试");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, router, retryTick, ready, student]);

  // 身份确认前（SSR + 客户端首帧 ready=false）渲染一致的加载态，避免 hydration mismatch
  if (!ready || !student) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-slate-400">加载中…</p>
      </div>
    );
  }
  if (notVisible)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-sm">
          <div className="mb-3 text-5xl">🔒</div>
          <h2 className="mb-2 text-xl font-black text-slate-800">这道题还没有开放哦</h2>
          <p className="mb-6 text-sm leading-7 text-slate-500">
            它还没有被放入练习池，也不在老师布置给你的任务里。
            <br />
            先去完成老师布置的任务，或等老师把它放进练习池吧～
          </p>
          <button
            onClick={() => router.push("/student")}
            className="rounded-full bg-orange-500 px-6 py-2.5 font-bold text-white shadow-sm transition hover:bg-orange-600"
          >
            返回我的主页
          </button>
        </div>
      </div>
    );
  if (!q)
    return (
      <div className="min-h-screen bg-slate-50 py-20">
        {loadErr ? (
          <FetchError message={loadErr} onRetry={() => setRetryTick((t) => t + 1)} />
        ) : (
          <p className="text-center text-slate-400">加载中…</p>
        )}
      </div>
    );

  const sid = student.id;
  const qid = q.id;

  const startTpl = lang === "cpp"
    ? "" // C++ 不预置任何模板，学生从零写
    : `# -*- coding: utf-8 -*-\n# 在这里写你的代码\n`;

  async function submitChoice(answer: string | string[]) {
    if (correct !== null) return;
    if (Array.isArray(answer) && answer.length === 0) return;
    const submitted = Array.isArray(answer) ? answer.slice().sort() : answer;
    const chosenText = Array.isArray(submitted) ? submitted.join(",") : submitted;
    try {
      const d = await api<{
        correct: boolean;
        analysis?: string;
        correctAnswer?: string;
      }>("/api/question/choice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: sid, questionId: qid, answer: submitted }),
      });
      setChosen(chosenText);
      setCorrectKey(d.correctAnswer || "");
      setCorrect(d.correct);
      if (d.correct) setCeleb(CELEB[Math.floor(Math.random() * CELEB.length)]);
      setJudge({
        raw: d.correct ? "AC" : "WA",
        correct: d.correct,
        message: d.correct ? "答对了！" : "再想想哦～",
        analysis: d.analysis,
        showAnalysis: true,
      });
    } catch (e: any) {
      setJudge({
        raw: "RE",
        correct: false,
        message: e?.message || "网络开小差啦，请重试",
        showAnalysis: false,
      });
    }
  }

  async function submitCode() {
    if (judging) return;
    setJudging(true);
    setJudge(null);
    try {
      const d = await api<{
        status: string;
        correct: boolean;
        message: string;
        detail?: string;
        timeUsedMs?: number;
      }>("/api/question/program", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: sid,
          questionId: qid,
          code,
          language: lang,
        }),
      });
      setJudge({
        raw: d.status,
        correct: d.correct,
        message: d.message,
        detail: d.detail,
        timeUsedMs: d.timeUsedMs,
        showAnalysis: !d.correct,
      });
      if (d.correct) setCeleb(CELEB[Math.floor(Math.random() * CELEB.length)]);
    } catch (e: any) {
      setJudge({
        raw: "RE",
        correct: false,
        message: e?.message || "网络开小差啦，请重试",
        showAnalysis: false,
      });
    } finally {
      setJudging(false);
    }
  }

  async function runOnce() {
    if (running) return;
    setRunning(true);
    setRunRes(null);
    try {
      const d = await api<{
        status: string;
        stdout?: string;
        stderr?: string;
        detail?: string;
        timeUsedMs?: number;
      }>("/api/question/program/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: sid,
          questionId: qid,
          code,
          language: lang,
          stdin,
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

  const correctLetters = normalizeAnswer(correctKey, q.type);

  return (
    <main className="min-h-screen bg-slate-50 pb-24">
      <header className="sticky top-0 z-30 bg-white/90 px-5 py-3 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div className="flex items-center gap-2">
            {/* Logo 位（占位）：明天替换为真实 logo 图片 */}
            <BrandLogo size={34} variant="white" />
            <span className="hidden text-xs font-black text-slate-400 sm:inline">
              {BRAND_NAME}
            </span>
            <button
              onClick={() => router.push("/student")}
              className="ml-1 text-sm font-bold text-slate-500 hover:text-indigo-500"
            >
              ← 返回题库
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
              {q.knowledge_point}
            </span>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-600">
              {DIFF_LABELS[q.difficulty]}
            </span>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-6">
        <div className="mb-4 flex items-center gap-2">
          <span className="text-2xl">📖</span>
          <h1 className="text-xl font-black text-slate-800">{q.title}</h1>
        </div>

        <div className="space-y-4">
          {q.exam_ref ? (
            <div className="rounded-2xl bg-orange-50 px-4 py-2 text-xs font-semibold text-orange-600">
              🏅 {q.exam_ref}
            </div>
          ) : null}
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <Markdown source={q.stem} />
          </div>

          {q.type === "choice" || q.type === "multi" || q.type === "judge" ? (
            <div>
              <div className="grid gap-2 sm:max-w-xl">
                {q.type === "choice" &&
                  q.options.map((opt, i) => {
                    const letter = "ABCD"[i];
                    return (
                      <button
                        key={i}
                        onClick={() => submitChoice(letter)}
                        disabled={correct !== null}
                        className={`flex items-start gap-3 rounded-xl border-2 px-4 py-3 text-left transition disabled:cursor-default ${
                          correct !== null
                            ? correctLetters.includes(letter)
                              ? "border-emerald-400 bg-emerald-50"
                              : chosen === letter
                                ? "border-rose-400 bg-rose-50"
                                : "border-slate-100 bg-slate-50 opacity-60"
                            : "border-slate-200 bg-white hover:border-indigo-400"
                        }`}
                      >
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-indigo-100 font-black text-indigo-600">
                          {letter}
                        </span>
                        <span className="text-slate-700">{opt}</span>
                      </button>
                    );
                  })}
                {q.type === "multi" && <>
                  <p className="mb-1 rounded-xl bg-cyan-50 px-3 py-2 text-sm font-semibold text-cyan-800">多选题：请勾选所有正确选项，全部选对才得分。</p>
                  {q.options.map((opt, i) => {
                    const letter = "ABCD"[i];
                    const selected = multiChosen.includes(letter);
                    const isAnswer = correctLetters.includes(letter);
                    return <button key={letter} type="button" disabled={correct !== null}
                      onClick={() => setMultiChosen((old) => old.includes(letter) ? old.filter((v) => v !== letter) : [...old, letter].sort())}
                      className={`flex items-start gap-3 rounded-xl border-2 px-4 py-3 text-left transition disabled:cursor-default ${correct !== null
                        ? isAnswer ? "border-emerald-400 bg-emerald-50" : selected ? "border-rose-400 bg-rose-50" : "border-slate-100 bg-slate-50 opacity-60"
                        : selected ? "border-indigo-400 bg-indigo-50" : "border-slate-200 bg-white hover:border-indigo-300"}`}>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center">
                        <span className={`flex h-6 w-6 items-center justify-center rounded-md border-2 transition ${selected || (correct !== null && isAnswer) ? "border-indigo-500 bg-indigo-500 text-white" : selected ? "border-rose-400 bg-rose-400 text-white" : "border-slate-300 bg-white"}`}>
                          {(selected || (correct !== null && isAnswer)) && <svg viewBox="0 0 20 20" className="h-4 w-4 fill-current"><path d="M16.7 5.3a1 1 0 0 1 0 1.4l-7 7a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.8 6.3-6.3a1 1 0 0 1 1.4 0z"/></svg>}
                        </span>
                      </span>
                      <span className="text-slate-700"><span className="mr-1.5 font-bold text-slate-500">{letter}.</span>{opt}</span>
                    </button>;
                  })}
                  <button type="button" onClick={() => submitChoice(multiChosen)} disabled={correct !== null || multiChosen.length === 0}
                    className="mt-2 w-full rounded-xl bg-indigo-500 py-3 font-black text-white hover:bg-indigo-600 disabled:opacity-40">
                    {correct !== null ? "本题已提交" : `提交多选答案${multiChosen.length ? `（已选 ${multiChosen.length} 项）` : ""}`}
                  </button>
                </>}
                {q.type === "judge" &&
                  ["true", "false"].map((v) => (
                    <button
                      key={v}
                      onClick={() => submitChoice(v)}
                      disabled={correct !== null}
                      className={`rounded-xl border-2 px-4 py-3 text-lg font-bold transition disabled:cursor-default ${
                        correct !== null
                          ? chosen === v
                            ? correct
                              ? "border-emerald-400 bg-emerald-50"
                              : "border-rose-400 bg-rose-50"
                            : "border-slate-100 bg-slate-50 opacity-60"
                          : "border-slate-200 bg-white hover:border-indigo-400"
                      }`}
                    >
                      {v === "true" ? "✅ 对" : "❌ 错"}
                    </button>
                  ))}
              </div>
            </div>
          ) : (
            <div>
              <div className="mb-3 grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl bg-white p-4 shadow-sm">
                  <p className="mb-1 text-sm font-black text-slate-700">输入格式</p>
                  <p className="text-sm text-slate-500">
                    从键盘读入一行数据，具体看题面～
                  </p>
                </div>
                <div className="rounded-2xl bg-white p-4 shadow-sm">
                  <p className="mb-1 text-sm font-black text-slate-700">限制</p>
                  <p className="text-sm text-slate-500">
                    时间 {q.time_limit_ms / 1000}s · 内存 {q.memory_limit_mb}MB
                  </p>
                </div>
              </div>

              <div className="mb-3 rounded-2xl bg-white p-4 shadow-sm">
                <p className="mb-2 text-sm font-black text-slate-700">📌 样例</p>
                <div className="space-y-2">
                  {q.test_cases.map((tc, i) => (
                    <div key={i} className="grid gap-2 text-sm sm:grid-cols-2">
                      <div className="rounded-lg bg-slate-100 p-2">
                        <span className="text-xs font-bold text-slate-400">
                          输入{i + 1}
                        </span>
                        <pre className="mt-1 whitespace-pre-wrap text-slate-700">
                          {tc.input || "(空)"}
                        </pre>
                      </div>
                      <div className="rounded-lg bg-slate-100 p-2">
                        <span className="text-xs font-bold text-slate-400">
                          输出{i + 1}
                        </span>
                        <pre className="mt-1 whitespace-pre-wrap text-emerald-700">
                          {tc.output}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mb-3 flex items-center gap-2">
                <span className="text-sm font-bold text-slate-600">
                  选择语言
                </span>
                <button
                  onClick={() => setLang("cpp")}
                  className={`rounded-lg px-3 py-1.5 text-sm font-bold ${
                    lang === "cpp"
                      ? "bg-sky-500 text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                  style={
                    q.language === "python"
                      ? { display: "none" }
                      : undefined
                  }
                >
                  C++
                </button>
                <button
                  onClick={() => setLang("python")}
                  className={`rounded-lg px-3 py-1.5 text-sm font-bold ${
                    lang === "python"
                      ? "bg-emerald-500 text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                  style={
                    q.language === "cpp" ? { display: "none" } : undefined
                  }
                >
                  Python
                </button>
                <span className="ml-auto text-xs text-slate-400">
                  {code ? `${code.length} 字符` : ""}
                </span>
              </div>

              <div className="h-72 overflow-hidden rounded-2xl shadow-sm">
                <CodeEditor
                  value={code || startTpl}
                  onChange={(v) => setCode(v)}
                  language={lang}
                />
              </div>

              {/* 标准输入：让孩子手动填 cin>>/input() 要用到的数据 */}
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
                  value={stdin}
                  onChange={(e) => setStdin(e.target.value)}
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
                      !runRes.detail && <p className="text-slate-400">（没有输出）</p>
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
                  「运行看看」只帮你试跑数据、看输出；判对错要点下面的「提交运行」（用题目里的隐藏测试数据）。
                </p>
              </div>

              <button
                onClick={submitCode}
                disabled={judging}
                className="mt-3 w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3.5 text-lg font-black text-white shadow-lg transition hover:opacity-90 disabled:opacity-50"
              >
                {judging ? "判题中…请稍候 🤖" : "🚀 提交判题"}
              </button>
            </div>
          )}
        </div>

        {judge && judge.showAnalysis && (
          <div
            className={`mt-5 rounded-2xl border-2 p-4 ${
              judge.correct
                ? "border-emerald-200 bg-emerald-50"
                : "border-amber-200 bg-amber-50"
            }`}
          >
            <p className="font-bold text-slate-800">
              {judge.correct ? celeb + "解析来啦！" : "📖 解析"}
            </p>
            {q.type !== "program" && correctKey && <p className="mt-2 font-bold text-emerald-700">正确答案：{q.type === "judge" ? (correctKey === "true" ? "正确" : "错误") : correctKey}</p>}
            <p className="mt-1 whitespace-pre-wrap text-slate-700">
              {q.type === "program"
                ? judge.correct
                  ? "全部测试用例都通过啦，可以把这道题加入收藏慢慢复习～"
                  : "别灰心，先看看下面的判题结果，再用助教求助一下～"
                : judge.analysis}
            </p>
          </div>
        )}

        {judge && q.type === "program" && judge.detail && (
          <div className="mt-3 overflow-hidden rounded-2xl bg-slate-950 p-4 text-sm text-slate-200 shadow-sm">
            <p className="mb-2 font-bold text-slate-300">判题详情</p>
            <pre className="whitespace-pre-wrap">{judge.detail}</pre>
          </div>
        )}

        {q.type === "program" && (
          <div className="mt-5 rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-black text-slate-700">判题结果</p>
              <p className="text-xs text-slate-400">
                剩余提交不限次数，错了再试试！
              </p>
            </div>
            {!judge ? (
              <p className="mt-2 text-sm text-slate-400">
                {judging ? "正在运行你的代码…" : "提交后在这里查看结果"}
              </p>
            ) : (
              <JudgeResult judge={judge} />
            )}
          </div>
        )}
      </div>

      <AiTutor
        studentId={student.id}
        questionId={q.id}
        judgeResult={
          q.type === "program" && judge && !judge.correct ? judge.raw : undefined
        }
        judgeDetail={q.type === "program" && judge ? judge.detail : undefined}
      />

      {(prevId || nextId) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-5 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center gap-3">
            <button
              onClick={() =>
                prevId !== null &&
                router.push(`/question/${prevId}?lang=${lang}`)
              }
              disabled={prevId === null}
              className="flex-1 rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-200 disabled:opacity-40"
            >
              ← 上一题
            </button>
            <button
              onClick={() => router.push(`/student?hl=${q.id}`)}
              className="rounded-xl bg-slate-50 px-4 py-3 text-sm font-bold text-slate-500 transition hover:bg-slate-100"
            >
              返回题库
            </button>
            <button
              onClick={() =>
                nextId !== null &&
                router.push(`/question/${nextId}?lang=${lang}`)
              }
              disabled={nextId === null}
              className={`flex-1 rounded-xl px-4 py-3 text-sm font-black text-white transition disabled:opacity-40 ${
                judge?.correct
                  ? "bg-emerald-500 hover:bg-emerald-600"
                  : "bg-indigo-500 hover:bg-indigo-600"
              }`}
            >
              下一题 →
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

const dmap: Record<string, string> = {
  AC: "AC",
  WA: "WA",
  TLE: "TLE",
  RE: "RE",
  CE: "编译错误",
  correct: "正确",
  wrong: "错误",
};

function JudgeResult({ judge }: { judge: any }) {
  const status = dmap[judge.raw] ?? judge.raw;
  const color =
    status === "AC"
      ? "text-emerald-500"
      : status === "编译错误"
        ? "text-rose-500"
        : status === "TLE"
          ? "text-orange-500"
          : status === "RE"
            ? "text-fuchsia-500"
            : "text-amber-500";
  const label =
    status === "AC"
      ? "AC ✅ 全部通过"
      : status === "编译错误"
        ? "编译错误 (CE)"
        : status === "TLE"
          ? "超出时间 (TLE)"
          : status === "RE"
            ? "运行错误 (RE)"
            : status === "WA"
              ? "答案错误 (WA)"
              : status;
  return (
    <div className="mt-2 flex items-center gap-3">
      <span className={`text-lg font-black ${color}`}>{label}</span>
      {judge.timeUsedMs !== undefined && (
        <span className="text-xs text-slate-400">用时 {judge.timeUsedMs}ms</span>
      )}
      {status === "RE" && judge.detail && (
        <span className="truncate text-xs text-slate-400">运行出错</span>
      )}
    </div>
  );
}