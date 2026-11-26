"use client";

import { useState } from "react";
import { CalendarClock, CheckCircle2, Download, FileSpreadsheet, UploadCloud } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { teacherApi } from "@/lib/teacher-client";
import { TYPE_LABELS } from "@/lib/constants";

type PreviewRow = {
  line: number;
  className: string;
  lessonContent: string;
  knowledgePoint: string;
  count: number;
  publishAt: string;
  deadline: string;
  title: string;
  questions: Array<{ id: number; title: string; type: string; difficulty: number; knowledgePoint: string }>;
  errors: string[];
};

function templateCsv() {
  const at = (days: number, hour: number) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(hour)}:00`;
  };
  return `班级,发布时间,上课内容,知识点,题量,截止时间\n启蒙一班 · 演示班,${at(1, 18)},学习 for 循环与累加,循环,5,${at(3, 20)}\n`;
}

function formatTime(value: string) {
  if (!value) return "不限";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
}

export function ScheduleImport({ onImported }: { onImported?: () => void }) {
  const [fileName, setFileName] = useState("");
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<PreviewRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [createdCount, setCreatedCount] = useState(0);
  const errorCount = preview.filter((row) => row.errors.length > 0).length;

  const downloadTemplate = () => {
    const blob = new Blob(["\uFEFF", templateCsv()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "课表导入模板.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const chooseFile = async (file: File | undefined) => {
    setError("");
    setMessage("");
    setPreview([]);
    setCreatedCount(0);
    if (!file) return;
    if (file.size > 200_000) return setError("CSV 文件不能超过 200KB");
    try {
      const text = await file.text();
      setCsv(text);
      setFileName(file.name);
    } catch {
      setError("文件读取失败，请重新选择");
    }
  };

  const requestPreview = async () => {
    if (!csv) return setError("请先选择 CSV 课表文件");
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = await teacherApi<{ preview: PreviewRow[]; errorCount: number }>("/api/teacher/schedule-import", {
        method: "POST", body: JSON.stringify({ csv, confirm: false }),
      });
      setPreview(data.preview);
      setMessage(data.errorCount ? `发现 ${data.errorCount} 行需要修正，本次不会创建任务。` : `全部 ${data.preview.length} 行检查通过，可以确认安排。`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = await teacherApi<{ createdCount: number }>("/api/teacher/schedule-import", {
        method: "POST", body: JSON.stringify({ csv, confirm: true }),
      });
      setCreatedCount(data.createdCount);
      setMessage(`已按课表创建 ${data.createdCount} 套定时试卷，学生只会在发布时间后看到。`);
      setPreview([]);
      onImported?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-green-600" /> 课表导入与自动安排</CardTitle>
          <CardDescription>Excel 编辑后另存为 UTF-8 CSV。系统按班级、知识点和题量从自己的题库组卷，预览无误后再统一创建定时任务。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-2xl bg-blue-50 p-4 text-sm leading-6 text-blue-950">
            <p className="font-semibold">每行就是一套课后练习卷</p>
            <p>必填：班级（全称或班级码）、发布时间、上课内容、知识点、题量；截止时间可留空。时间按北京时间理解。</p>
            <p>优先精确匹配知识点，再结合上课内容检索；题库题量不足的行会明确提示，不会用无关题目凑数。</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={downloadTemplate} className="h-11 rounded-full"><Download className="mr-2 h-4 w-4" /> 下载 CSV 模板</Button>
            <label className="inline-flex h-11 cursor-pointer items-center rounded-full bg-orange-500 px-5 text-sm font-semibold text-white hover:bg-orange-600">
              <UploadCloud className="mr-2 h-4 w-4" /> 选择课表 CSV
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => chooseFile(e.target.files?.[0])} />
            </label>
            {fileName && <span className="text-sm text-slate-600">{fileName}</span>}
          </div>
          <Button onClick={requestPreview} disabled={!csv || busy} className="h-11 rounded-full bg-blue-600 hover:bg-blue-700">
            {busy && !preview.length ? "正在检查…" : "检查并预览安排"}
          </Button>
          {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          {message && <p className={`rounded-xl px-4 py-3 text-sm ${errorCount ? "bg-amber-50 text-amber-800" : "bg-green-50 text-green-700"}`}>{message}</p>}
          {createdCount > 0 && <p className="flex items-center gap-2 text-green-700"><CheckCircle2 className="h-5 w-5" /> 可前往「布置任务」查看发布时间与完成进度。</p>}
        </CardContent>
      </Card>

      {preview.length > 0 && <Card>
        <CardHeader>
          <CardTitle className="text-base">导入预览：{preview.length - errorCount} 行可安排，{errorCount} 行待修正</CardTitle>
          <CardDescription>点击每一行可展开查看系统选中的题目。只有全部行通过检查才会创建，避免半张课表入库。</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {preview.map((row) => <details key={row.line} className={`rounded-2xl border p-4 ${row.errors.length ? "border-red-200 bg-red-50/50" : "border-green-200 bg-green-50/40"}`}>
              <summary className="cursor-pointer list-none">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><span className="mr-2 text-xs text-slate-500">第 {row.line} 行</span><span className="font-semibold text-slate-800">{row.className} · {row.title}</span></div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${row.errors.length ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>{row.errors.length ? `${row.errors.length} 个问题` : "检查通过"}</span>
                </div>
                <p className="mt-2 text-sm text-slate-600"><CalendarClock className="mr-1 inline h-4 w-4" />{formatTime(row.publishAt)} 发布 · {row.knowledgePoint} · {row.count} 道 · 截止 {formatTime(row.deadline)}</p>
              </summary>
              {row.errors.length > 0 && <ul className="mt-3 list-inside list-disc text-sm text-red-700">{row.errors.map((item) => <li key={item}>{item}</li>)}</ul>}
              {row.questions.length > 0 && <div className="mt-3 grid gap-2 sm:grid-cols-2">{row.questions.map((q) => <div key={q.id} className="rounded-lg bg-white px-3 py-2 text-sm text-slate-700">#{q.id} · {TYPE_LABELS[q.type] || q.type} · {q.title}<span className="ml-1 text-xs text-slate-400">{q.knowledgePoint}</span></div>)}</div>}
            </details>)}
          </div>
          <Button onClick={confirmImport} disabled={busy || errorCount > 0} className="mt-5 h-11 rounded-full bg-green-600 px-6 hover:bg-green-700">
            {busy ? "正在创建…" : `确认创建 ${preview.length} 套定时试卷`}
          </Button>
        </CardContent>
      </Card>}
    </div>
  );
}
