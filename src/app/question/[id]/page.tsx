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
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";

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

const JUDGE_STATUS = {
  AC: { label: "AC ✅ 全部通过", color: "text-green-500", bg: "bg-green-100", border: "border-green-200" },
  WA: { label: "答案错误 (WA)", color: "text-amber-500", bg: "bg-amber-100", border: "border-amber-200" },
  TLE: { label: "超出时间 (TLE)", color: "text-orange-500", bg: "bg-orange-100", border: "border-orange-200" },
  RE: { label: "运行错误 (RE)", color: "text-fuchsia-500", bg: "bg-fuchsia-100", border: "border-fuchsia-200" },
  CE: { label: "编译错误 (CE)", color: "text-rose-500", bg: "bg-rose-100", border: "border-rose-200" },
  correct: { label: "正确", color: "text-green-500", bg: "bg-green-100", border: "border-green-200" },
  wrong: { label: "错误", color: "text-rose-500", bg: "bg-rose-100", border: "border-rose-200" },
};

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
  const [stdin, setStdin] = useState("");
  const [running, setRunning] = useState(false);
  const [runRes, setRunRes] = useState<{
    stdout?: string;
    stderr?: string;
    detail?: string;
    timeUsedMs?: number;
  } | null>(null);
  const [judge, setJudge] = useState<{
    raw: string;
    correct: boolean;
    message: string;
    detail?: string;
    timeUsedMs?: number;
    showAnalysis: boolean;
    analysis?: string;
  } | null>(null);
  const [order, setOrder] = useState<number[]>([]);

  useEffect(() => {
    if (q?.type !== "program") return;
    if (q.language === "python") {
      setLangState("python");
    } else if (q.language === "cpp") {
      setLangState("cpp");
    } else {
      try {
        const saved = window.localStorage.getItem("oj_lang");
        if (saved === "python" || saved === "cpp") setLangState(saved);
      } catch {}
    }
  }, [q?.id, q?.type, q?.language]);

  function setLang(l: "cpp" | "python") {
    setLangState(l);
    try {
      window.localStorage.setItem("oj_lang", l);
    } catch {}
  }

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem("oj_q_order");
      const arr: number[] = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr) && arr.length) setOrder(arr);
    } catch {}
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
        if (e?.status === 403) {
          setNotVisible(true);
        } else {
          setLoadErr(e?.message || "加载失败，请重试");
        }
      }
    })();
    return () => { cancelled = true; };
  }, [id, router, retryTick, ready, student]);

  if (!ready || !student) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-muted-foreground">加载中…</p>
      </div>
    );
  }
  if (notVisible)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
        <Card className="w-full max-w-md">
          <CardContent className="p-8 text-center">
            <div className="mb-3 text-5xl">🔒</div>
            <h2 className="mb-2 text-xl font-bold text-foreground">这道题还没有开放哦</h2>
            <p className="mb-6 text-sm leading-7 text-muted-foreground">
              它还没有被放入练习池，也不在老师布置给你的任务里。
              <br />
              先去完成老师布置的任务，或等老师把它放进练习池吧～
            </p>
            <Button onClick={() => router.push("/student")} className="w-full">
              返回我的主页
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  if (!q)
    return (
      <div className="min-h-screen bg-background py-20">
        {loadErr ? (
          <FetchError message={loadErr} onRetry={() => setRetryTick((t) => t + 1)} />
        ) : (
          <p className="text-center text-muted-foreground">加载中…</p>
        )}
      </div>
    );

  const sid = student.id;
  const qid = q.id;
  const startTpl = lang === "cpp" ? "" : `# -*- coding: utf-8 -*-\n# 在这里写你的代码\n`;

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
        body: JSON.stringify({ studentId: sid, questionId: qid, code, language: lang }),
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
        body: JSON.stringify({ studentId: sid, questionId: qid, code, language: lang, stdin }),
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
    <main className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-30 bg-background/90 px-4 py-3 shadow-sm backdrop-blur border-b border-border">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div className="flex items-center gap-2">
            <BrandLogo size={34} variant="light" />
            <span className="hidden text-xs font-bold text-muted-foreground sm:inline">
              {BRAND_NAME}
            </span>
            <Button variant="ghost" size="sm" onClick={() => router.push("/student")} className="ml-1 text-sm font-bold text-muted-foreground hover:text-primary">
              ← 返回题库
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="bg-primary/10 text-primary">
              {q.knowledge_point}
            </Badge>
            <Badge variant="secondary" className={`${DIFF_BADGE[q.difficulty].bg} ${DIFF_BADGE[q.difficulty].text}`}>
              {DIFF_LABELS[q.difficulty]}
            </Badge>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-6">
        <div className="mb-4 flex items-center gap-2">
          <span className="text-2xl">📖</span>
          <h1 className="text-xl font-bold text-foreground">{q.title}</h1>
        </div>

        <div className="space-y-4">
          {q.exam_ref ? (
            <Badge variant="secondary" className="bg-amber-100 text-amber-600 px-3 py-1.5 text-xs font-semibold">
              🏅 {q.exam_ref}
            </Badge>
          ) : null}

          <Card>
            <CardContent className="p-5">
              <Markdown source={q.stem} />
            </CardContent>
          </Card>

          {q.type === "choice" || q.type === "multi" || q.type === "judge" ? (
            <Card>
              <CardContent className="p-5">
                <div className="grid gap-2 sm:max-w-xl">
                  {q.type === "choice" && (
                    <>
                      {q.options.map((opt, i) => {
                        const letter = "ABCD"[i];
                        return (
                          <Button
                            key={i}
                            variant={correct !== null
                              ? correctLetters.includes(letter)
                                ? "default"
                                : chosen === letter
                                  ? "destructive"
                                  : "outline"
                              : "outline"}
                            disabled={correct !== null}
                            onClick={() => submitChoice(letter)}
                            className={`w-full justify-start gap-3 rounded-xl border-2 px-4 py-3 text-left transition disabled:cursor-default ${
                              correct !== null
                                ? correctLetters.includes(letter)
                                  ? "border-green-400 bg-green-50 text-green-700"
                                  : chosen === letter
                                    ? "border-rose-400 bg-rose-50 text-rose-700"
                                    : "border-border bg-muted/50 text-muted"
                                : "border-border bg-background hover:border-primary/50"
                            }`}
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 font-black text-primary">
                              {letter}
                            </span>
                            <span className="text-foreground">{opt}</span>
                          </Button>
                        );
                      })}
                    </>
                  )}
                  {q.type === "multi" && (
                    <>
                      <p className="mb-1 rounded-xl bg-cyan-50 px-3 py-2 text-sm font-semibold text-cyan-800">
                        多选题：请勾选所有正确选项，全部选对才得分。
                      </p>
                      {q.options.map((opt, i) => {
                        const letter = "ABCD"[i];
                        const selected = multiChosen.includes(letter);
                        const isAnswer = correctLetters.includes(letter);
                        return (
                          <Button
                            key={letter}
                            type="button"
                            variant={correct !== null
                              ? isAnswer
                                ? "default"
                                : selected
                                  ? "destructive"
                                  : "outline"
                              : selected
                                ? "default"
                                : "outline"}
                            disabled={correct !== null}
                            onClick={() =>
                              setMultiChosen((old) =>
                                old.includes(letter)
                                  ? old.filter((v) => v !== letter)
                                  : [...old, letter].sort()
                              )
                            }
                            className={`w-full justify-start gap-3 rounded-xl border-2 px-4 py-3 text-left transition disabled:cursor-default ${
                              correct !== null
                                ? isAnswer
                                  ? "border-green-400 bg-green-50 text-green-700"
                                  : selected
                                    ? "border-rose-400 bg-rose-50 text-rose-700"
                                    : "border-border bg-muted/50 text-muted"
                                : selected
                                  ? "border-primary bg-primary/10 text-primary"
                                  : "border-border bg-background hover:border-primary/50"
                            }`}
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center">
                              <span className={`flex h-6 w-6 items-center justify-center rounded-md border-2 transition ${
                                selected || (correct !== null && isAnswer)
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : selected
                                    ? "border-rose-400 bg-rose-400 text-white"
                                    : "border-border bg-background"
                              }`}>
                                {(selected || (correct !== null && isAnswer)) && (
                                  <svg viewBox="0 0 20 20" className="h-4 w-4 fill-current">
                                    <path d="M16.7 5.3a1 1 0 0 1 0 1.4l-7 7a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.8 6.3-6.3a1 1 0 0 1 1.4 0z" />
                                  </svg>
                                )}
                              </span>
                            </span>
                            <span className="text-foreground">
                              <span className="mr-1.5 font-bold text-muted-foreground">{letter}.</span>{opt}
                            </span>
                          </Button>
                        );
                      })}
                      <Button
                        type="button"
                        onClick={() => submitChoice(multiChosen)}
                        disabled={correct !== null || multiChosen.length === 0}
                        className="mt-2 w-full rounded-xl py-3 font-black"
                      >
                        {correct !== null
                          ? "本题已提交"
                          : `提交多选答案${multiChosen.length ? `（已选 ${multiChosen.length} 项）` : ""}`}
                      </Button>
                    </>
                  )}
                  {q.type === "judge" && (
                    <>
                      {["true", "false"].map((v) => (
                        <Button
                          key={v}
                          variant={correct !== null
                            ? chosen === v
                              ? correct
                                ? "default"
                                : "destructive"
                              : "outline"
                            : "outline"}
                          disabled={correct !== null}
                          onClick={() => submitChoice(v)}
                          className={`w-full rounded-xl border-2 px-4 py-3 text-lg font-bold transition disabled:cursor-default ${
                            correct !== null
                              ? chosen === v
                                ? correct
                                  ? "border-green-400 bg-green-50 text-green-700"
                                  : "border-rose-400 bg-rose-50 text-rose-700"
                                : "border-border bg-muted/50 text-muted"
                              : "border-border bg-background hover:border-primary/50"
                          }`}
                        >
                          {v === "true" ? "✅ 对" : "❌ 错"}
                        </Button>
                      ))}
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardContent className="p-4">
                    <p className="mb-1 text-sm font-bold text-foreground">输入格式</p>
                    <p className="text-sm text-muted-foreground">
                      从键盘读入一行数据，具体看题面～
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="mb-1 text-sm font-bold text-foreground">限制</p>
                    <p className="text-sm text-muted-foreground">
                      时间 {q.time_limit_ms / 1000}s · 内存 {q.memory_limit_mb}MB
                    </p>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardContent className="p-4">
                  <p className="mb-2 text-sm font-bold text-foreground">📌 样例</p>
                  <div className="space-y-2">
                    {q.test_cases.map((tc, i) => (
                      <div key={i} className="grid gap-2 text-sm sm:grid-cols-2">
                        <div className="rounded-lg bg-muted p-2">
                          <span className="text-xs font-bold text-muted-foreground">输入{i + 1}</span>
                          <pre className="mt-1 whitespace-pre-wrap text-foreground">{tc.input || "(空)"}</pre>
                        </div>
                        <div className="rounded-lg bg-muted p-2">
                          <span className="text-xs font-bold text-muted-foreground">输出{i + 1}</span>
                          <pre className="mt-1 whitespace-pre-wrap text-green-600">{tc.output}</pre>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-foreground">选择语言</span>
                <Button
                  variant={lang === "cpp" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setLang("cpp")}
                  style={q.language === "python" ? { display: "none" } : undefined}
                >
                  C++
                </Button>
                <Button
                  variant={lang === "python" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setLang("python")}
                  style={q.language === "cpp" ? { display: "none" } : undefined}
                >
                  Python
                </Button>
                <span className="ml-auto text-xs text-muted-foreground">
                  {code ? `${code.length} 字符` : ""}
                </span>
              </div>

              <div className="h-72 overflow-hidden rounded-2xl shadow-sm border border-border">
                <CodeEditor
                  value={code || startTpl}
                  onChange={(v) => setCode(v)}
                  language={lang}
                />
              </div>

              {/* 标准输入 */}
              <Card className="border-border">
                <CardContent className="p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-foreground">⌨️ 试跑数据（程序里读入的内容）</p>
                    <Button
                      onClick={runOnce}
                      disabled={running}
                      size="sm"
                    >
                      {running ? "运行中…" : "▶ 运行看看"}
                    </Button>
                  </div>
                  <Textarea
                    value={stdin}
                    onChange={(e) => setStdin(e.target.value)}
                    placeholder="在这里输入数据，比如：5 3（每行一个数据）"
                    rows={2}
                    className="mt-2 w-full resize-y rounded-xl border border-border bg-muted p-2 font-mono text-sm text-foreground outline-none focus:border-primary"
                  />
                  {runRes && (
                    <div className="mt-2 rounded-xl bg-slate-900 p-3 font-mono text-xs text-slate-100 whitespace-pre-wrap">
                      {runRes.detail && <p className="mb-1 text-amber-300">{runRes.detail}</p>}
                      {runRes.stdout ? (
                        <p>
                          <span className="text-green-400">输出：</span>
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
                  <p className="mt-2 text-xs text-muted-foreground">
                    「运行看看」只帮你试跑数据、看输出；判对错要点下面的「提交判题」（用题目里的隐藏测试数据）。
                  </p>
                </CardContent>
              </Card>

              <Button
                onClick={submitCode}
                disabled={judging}
                className="w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3.5 text-lg font-black text-white shadow-lg transition hover:opacity-90 disabled:opacity-50"
              >
                {judging ? "判题中…请稍候 🤖" : "🚀 提交判题"}
              </Button>
            </div>
          )}

          {judge && judge.showAnalysis && (
            <Card className={`${judge.correct ? "border-green-200 bg-green-50" : "border-amber-200 bg-amber-50"}`}>
              <CardContent className="p-4">
                <p className="font-bold text-foreground">
                  {judge.correct ? celeb + "解析来啦！" : "📖 解析"}
                </p>
                {q.type !== "program" && correctKey && (
                  <p className="mt-2 font-bold text-green-600">
                    正确答案：{q.type === "judge" ? (correctKey === "true" ? "正确" : "错误") : correctKey}
                  </p>
                )}
                <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                  {q.type === "program"
                    ? judge.correct
                      ? "全部测试用例都通过啦，可以把这道题加入收藏慢慢复习～"
                      : "别灰心，先看看下面的判题结果，再用助教求助一下～"
                    : judge.analysis}
                </p>
              </CardContent>
            </Card>
          )}

          {judge && q.type === "program" && judge.detail && (
            <Card className="bg-slate-950 border-slate-800">
              <CardContent className="p-4">
                <p className="mb-2 font-bold text-slate-300">判题详情</p>
                <pre className="whitespace-pre-wrap text-sm text-slate-200">{judge.detail}</pre>
              </CardContent>
            </Card>
          )}

          {q.type === "program" && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-bold text-foreground">判题结果</CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  剩余提交不限次数，错了再试试！
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!judge ? (
                  <p className="text-sm text-muted-foreground">
                    {judging ? "正在运行你的代码…" : "提交后在这里查看结果"}
                  </p>
                ) : (
                  <JudgeResult judge={judge} />
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <AiTutor
        studentId={student.id}
        questionId={q.id}
        judgeResult={q.type === "program" && judge && !judge.correct ? judge.raw : undefined}
        judgeDetail={q.type === "program" && judge ? judge.detail : undefined}
      />

      {(prevId || nextId) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center gap-3">
            <Button
              variant="outline"
              onClick={() => prevId !== null && router.push(`/question/${prevId}?lang=${lang}`)}
              disabled={prevId === null}
              className="flex-1"
            >
              ← 上一题
            </Button>
            <Button variant="ghost" onClick={() => router.push(`/student?hl=${q.id}`)} className="flex-1">
              返回题库
            </Button>
            <Button
              onClick={() => nextId !== null && router.push(`/question/${nextId}?lang=${lang}`)}
              disabled={nextId === null}
              className={`flex-1 ${judge?.correct ? "bg-green-500 hover:bg-green-600" : "bg-primary hover:bg-primary/90"}`}
            >
              下一题 →
            </Button>
          </div>
        </div>
      )}
    </main>
  );
}

function JudgeResult({ judge }: { judge: any }) {
  const status = JUDGE_STATUS[judge.raw as keyof typeof JUDGE_STATUS] || JUDGE_STATUS.WA;
  return (
    <div className="mt-2 flex items-center gap-3">
      <Badge variant="secondary" className={`${status.bg} ${status.color} ${status.border} text-lg font-black`}>
        {status.label}
      </Badge>
      {judge.timeUsedMs !== undefined && (
        <span className="text-xs text-muted-foreground">用时 {judge.timeUsedMs}ms</span>
      )}
      {judge.raw === "RE" && judge.detail && (
        <span className="truncate text-xs text-muted-foreground">运行出错</span>
      )}
    </div>
  );
}

const DIFF_BADGE: Record<number, { bg: string; text: string; label: string }> = {
  0: { bg: "bg-slate-100", text: "text-slate-600", label: "全部" },
  1: { bg: "bg-green-100", text: "text-green-600", label: DIFF_LABELS[1] },
  2: { bg: "bg-blue-100", text: "text-blue-600", label: DIFF_LABELS[2] },
  3: { bg: "bg-amber-100", text: "text-amber-600", label: DIFF_LABELS[3] },
  4: { bg: "bg-orange-100", text: "text-orange-600", label: DIFF_LABELS[4] },
  5: { bg: "bg-red-100", text: "text-red-600", label: DIFF_LABELS[5] },
};