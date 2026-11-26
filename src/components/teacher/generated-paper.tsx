"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, Layers3, Send } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { teacherApi } from "@/lib/teacher-client";
import { TYPE_LABELS } from "@/lib/constants";

type GeneratedQuestion = { id?: number; type: string; title: string; difficulty?: number };
type ClassItem = { id: number; name: string; code?: string | null };

export function GeneratedPaper({
  questions,
  classes,
  knowledgePoint,
  onPublished,
}: {
  questions: GeneratedQuestion[];
  classes: ClassItem[];
  knowledgePoint: string;
  onPublished?: () => void;
}) {
  const usable = useMemo(() => questions.filter((q): q is GeneratedQuestion & { id: number } => Number.isInteger(q.id) && Number(q.id) > 0), [questions]);
  const signature = usable.map((q) => q.id).join(",");
  const [selected, setSelected] = useState<number[]>([]);
  const [classId, setClassId] = useState("");
  const [title, setTitle] = useState(`${knowledgePoint || "综合练习"} · AI 练习卷`);
  const [mode, setMode] = useState<"now" | "scheduled">("now");
  const [publishAt, setPublishAt] = useState("");
  const [deadline, setDeadline] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setSelected(signature ? signature.split(",").map(Number) : []);
  }, [signature]);
  useEffect(() => {
    if (!classId && classes.length) setClassId(String(classes[0].id));
  }, [classes, classId]);

  const toggle = (id: number) => {
    setSelected((old) => old.includes(id) ? old.filter((item) => item !== id) : [...old, id]);
  };

  const publish = async () => {
    setError("");
    setMessage("");
    if (!classId) return setError("请选择要发布的班级");
    if (!title.trim()) return setError("请填写试卷名称");
    if (!selected.length) return setError("请至少选择一道题");
    if (mode === "scheduled" && !publishAt) return setError("请选择定时发布时间");
    setBusy(true);
    try {
      const data = await teacherApi<{ id: number; scheduled: boolean }>("/api/teacher/assignments", {
        method: "POST",
        body: JSON.stringify({
          classId: Number(classId),
          title: title.trim(),
          questionIds: selected,
          publishAt: mode === "scheduled" ? publishAt : null,
          deadline: deadline || null,
        }),
      });
      setMessage(data.scheduled ? "试卷已安排，到发布时间后会自动出现在学生任务中。" : "整卷发布成功，学生现在就可以进入作答。 ");
      onPublished?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!usable.length) return null;
  return (
    <Card className="mt-5 border-blue-200 bg-gradient-to-br from-blue-50 to-orange-50/60">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-blue-950">
          <Layers3 className="h-5 w-5 text-blue-600" /> 将本次新题组成一套试卷
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-slate-600">已自动勾选全部 {usable.length} 道新题。发布后会沿用整卷题号导航，学生可逐题作答、随时回看进度。</p>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-sm font-medium text-slate-700">试卷名称
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} className="h-11 w-full rounded-xl border border-blue-200 bg-white px-3 outline-none focus:ring-2 focus:ring-blue-300" />
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">发布班级
            <select value={classId} onChange={(e) => setClassId(e.target.value)} className="h-11 w-full rounded-xl border border-blue-200 bg-white px-3 outline-none focus:ring-2 focus:ring-blue-300">
              <option value="">请选择班级</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}{c.code ? `（${c.code}）` : ""}</option>)}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMode("now")} className={`min-h-11 rounded-full px-4 text-sm font-semibold transition ${mode === "now" ? "bg-orange-500 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>
            <Send className="mr-1 inline h-4 w-4" /> 立即发布
          </button>
          <button type="button" onClick={() => setMode("scheduled")} className={`min-h-11 rounded-full px-4 text-sm font-semibold transition ${mode === "scheduled" ? "bg-blue-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>
            <CalendarClock className="mr-1 inline h-4 w-4" /> 定时发布
          </button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {mode === "scheduled" && <label className="space-y-1 text-sm font-medium text-slate-700">发布时间（北京时间）
            <input type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} className="h-11 w-full rounded-xl border border-blue-200 bg-white px-3" />
          </label>}
          <label className="space-y-1 text-sm font-medium text-slate-700">截止时间（选填）
            <input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="h-11 w-full rounded-xl border border-blue-200 bg-white px-3" />
          </label>
        </div>
        <details className="rounded-xl bg-white/80 p-3">
          <summary className="cursor-pointer text-sm font-medium text-slate-700">试卷题目（已选 {selected.length}/{usable.length}）</summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {usable.map((q) => <label key={q.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-blue-50">
              <input type="checkbox" checked={selected.includes(q.id)} onChange={() => toggle(q.id)} className="h-4 w-4 accent-blue-600" />
              <span className="text-slate-700">#{q.id} · {TYPE_LABELS[q.type] || q.type} · {q.title}</span>
            </label>)}
          </div>
        </details>
        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {message && <p className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700"><CheckCircle2 className="mr-1 inline h-4 w-4" />{message}</p>}
        <Button onClick={publish} disabled={busy || !classes.length} className="h-11 rounded-full bg-blue-600 px-6 hover:bg-blue-700">
          {busy ? "正在组卷发布…" : mode === "scheduled" ? `定时发布 ${selected.length} 道题` : `一键发布整套试卷（${selected.length} 道）`}
        </Button>
      </CardContent>
    </Card>
  );
}
