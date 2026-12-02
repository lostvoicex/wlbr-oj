"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DIFF_LABELS, LANG_LABELS } from "@/lib/constants";
import { categoryOfExamSys } from "@/lib/course";
import { api as req } from "@/lib/client";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
import { AssignBlock } from "@/components/teacher/assign-block";
import { ArchiveTab } from "@/components/teacher/archive-tab";
import { ChangePasswordButton } from "@/components/change-password";
import { ChangeUsernameButton } from "@/components/change-username";
import LearningAnalytics from "@/components/learning-analytics";
import { GeneratedPaper } from "@/components/teacher/generated-paper";
import { ScheduleImport } from "@/components/teacher/schedule-import";
import { normalizeAnswer } from "@/lib/answers";

const TYPE_LABEL: Record<string, string> = {
  choice: "单选",
  multi: "多选",
  judge: "判断",
  program: "编程",
};

function token() {
  try {
    return JSON.parse(localStorage.getItem("oj_teacher") || "{}").token || "";
  } catch {
    return "";
  }
}
async function tapi<T = any>(url: string, options: RequestInit = {}) {
  return req<T>(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-teacher-token": token(),
      ...(options.headers || {}),
    },
  });
}

/** 全站导航栏「AI 出题中」提示条：出题任务在途时在顶部显示，点击回出题页。 */
function GenRunningBanner({ onJump }: { onJump: () => void }) {
  const [running, setRunning] = useState(false);
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    let timer: any = null;
    (async () => {
      const d = await tapi<any>("/api/teacher/generate/status").catch(() => null);
      if (!alive) return;
      const isRunning = !!d?.running || d?.job?.status === "running";
      setRunning(isRunning);
      setCount(d?.job?.insertedCount || 0);
      if (isRunning) {
        timer = setInterval(async () => {
          const r = await tapi<any>("/api/teacher/generate/status").catch(() => null);
          if (!alive) return;
          const still = !!r?.running || r?.job?.status === "running";
          setRunning(still);
          setCount(r?.job?.insertedCount || 0);
          if (!still) clearInterval(timer);
        }, 3000);
      }
    })();
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, []);
  if (!running) return null;
  return (
    <button
      onClick={onJump}
      className="flex w-full items-center justify-center gap-2 bg-emerald-500 px-4 py-1.5 text-sm font-bold text-white hover:bg-emerald-600"
    >
      <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-white" />
      🤖 AI 出题中…已入库 {count} 道　点击回到出题页
    </button>
  );
}

export default function TeacherAdmin() {
  const router = useRouter();
  const [authed, setAuthed] = useState(false);
  const [tab, setTab] = useState("class");

  useEffect(() => {
    if (!token()) {
      router.replace("/teacher/login");
      return;
    }
    setAuthed(true);
  }, [router]);

  if (!authed) return null;
  return (
    <main className="min-h-screen bg-slate-100">
      <header className="bg-slate-900 px-5 py-3 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {/* Logo 位（占位）：明天替换为真实 logo 图片 */}
            <BrandLogo size={34} variant="light" />
            <h1 className="truncate font-black">{BRAND_NAME} · 教师工作台</h1>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ChangeUsernameButton
              endpoint="/api/teacher/username"
              tokenHeader="x-teacher-token"
              tokenCacheKey="oj_teacher"
              accent="#ff7a45"
            />
            <ChangePasswordButton
              endpoint="/api/teacher/password"
              tokenHeader="x-teacher-token"
              tokenCacheKey="oj_teacher"
              accent="#ff7a45"
            />
            <button
              onClick={() => {
                localStorage.removeItem("oj_teacher");
                router.replace("/teacher/login");
              }}
              className="shrink-0 whitespace-nowrap rounded-full bg-white/10 px-4 py-1.5 text-sm hover:bg-white/20"
            >
              退出
            </button>
          </div>
        </div>
        <GenRunningBanner onJump={() => setTab("gen")} />
      </header>
      <div className="mx-auto max-w-6xl px-5 py-5">
        <div className="mb-4 -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0">
          {(
            [
              ["class", "👥 班级与学生"],
              ["gen", "🤖 AI 出题组卷"],
              ["bank", "🗂 题库与知识点"],
              ["schedule", "📅 课表导入"],
              ["archive", "🗂️ 教学记录"],
              ["data", "📊 班级数据"],
              ["assess", "🎯 能力评估"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-bold sm:px-4 ${
                tab === k
                  ? "bg-slate-800 text-white shadow"
                  : "bg-white text-slate-600 shadow-sm hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "class" && <ClassesTab />}
        {tab === "gen" && <GenTab />}
        {tab === "bank" && <BankTab />}
        {tab === "schedule" && <ScheduleImport onImported={() => setTab("archive")} />}
        {tab === "archive" && <ArchiveTab />}
        {tab === "data" && <DataTab />}
        {tab === "assess" && <AssessTab />}
      </div>
    </main>
  );
}

function ClassesTab() {
  const [classes, setClasses] = useState<any[]>([]);
  const [newName, setNewName] = useState("");
  const refresh = () => tapi("/api/teacher/classes").then((d) => setClasses(d.classes || []));
  useEffect(() => {
    refresh();
  }, []);

  async function addClass() {
    if (!newName.trim()) return;
    await tapi("/api/teacher/classes", { method: "POST", body: JSON.stringify({ name: newName }) });
    setNewName("");
    refresh();
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2 rounded-2xl bg-white p-4 shadow-sm">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addClass()}
          placeholder="新班级名称，例如：三年级A班"
          className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-500"
        />
        <button
          onClick={addClass}
          className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-bold text-white"
        >
          + 新建班级
        </button>
      </div>

      {classes.map((c) => (
        <ClassCard key={c.id} cls={c} onChanged={refresh} />
      ))}
      {classes.length === 0 && (
        <p className="rounded-2xl bg-white py-10 text-center text-sm text-slate-400 shadow-sm">
          还没有班级，先新建一个吧！
        </p>
      )}
    </section>
  );
}

function ClassCard({ cls, onChanged }: { cls: any; onChanged: () => void }) {
  const [names, setNames] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [showImport, setShowImport] = useState(false);

  async function importStudents() {
    const list = names
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!list.length) { setMsg("请先填写学生名单"); setTimeout(() => setMsg(""), 2500); return; }
    if (list.length > 200) { setMsg(`单次最多导入 200 人（当前 ${list.length}）`); setTimeout(() => setMsg(""), 3000); return; }
    setBusy(true);
    try {
      const res: any = await tapi(`/api/teacher/classes/${cls.id}/students`, {
        method: "POST",
        body: JSON.stringify({ names: list }),
      });
      const ins = res?.count ?? (Array.isArray(res?.inserted) ? res.inserted.length : list.length);
      const skp: string[] = res?.skipped || [];
      setMsg(
        `成功导入 ${ins} 人` +
          (skp.length ? `，跳过(重名)：${skp.join("、")}` : "") +
          `；班级码 ${res?.classCode || cls.code} 发给学生即可进入`,
      );
      setTimeout(() => setMsg(""), 5000);
      setNames("");
      onChanged();
    } finally {
      setBusy(false);
    }
  }
  async function delStudent(id: number) {
    await tapi(`/api/teacher/students/${id}`, { method: "DELETE" });
    onChanged();
  }
  async function resetPwd(id: number, nm: string) {
    const p = prompt(`重置「${nm}」的密码为？（默认 123456）`, "123456");
    if (p === null) return;
    const pass = String(p).trim();
    if (!pass || pass.length < 4) return alert("密码至少 4 位");
    await tapi(`/api/teacher/students/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ password: pass }),
    });
    setMsg(`已重置「${nm}」的密码`);
    setTimeout(() => setMsg(""), 2500);
  }
  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setMsg("班级码已复制，发给学生即可进入");
      setTimeout(() => setMsg(""), 2500);
    } catch {
      setMsg(`请手动复制班级码：${code}`);
    }
  }
  async function copyParentCode(code: string, name: string) {
    try {
      await navigator.clipboard.writeText(code);
      setMsg(`已复制 ${name} 的家长报告码，家长可在首页「家长报告」中查看`);
      setTimeout(() => setMsg(""), 4500);
    } catch {
      setMsg(`${name} 的家长报告码：${code}`);
    }
  }
  async function delClass() {
    if (confirm(`确定删除班级「${cls.name}」及其所有学生吗？`)) {
      await tapi(`/api/teacher/classes/${cls.id}`, { method: "DELETE" });
      onChanged();
    }
  }

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-black text-slate-800">
          {cls.name}
          <span className="ml-2 text-xs font-normal text-slate-400">
            {cls.studentCount} 名学生
          </span>
        </h3>
        <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
          <button
            onClick={() => cls.code && copyCode(cls.code)}
            title="复制班级码发给学生"
            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-sm font-bold text-amber-700 hover:bg-amber-200"
          >
            <span>班级码</span>
            <span className="tracking-wider">{cls.code}</span>
            <span className="text-xs font-normal opacity-70">⧉</span>
          </button>
          <button
            onClick={delClass}
            className="shrink-0 whitespace-nowrap text-sm text-rose-500 hover:underline"
          >
            删除班级
          </button>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        {cls.students.map((s: any) => (
          <span
            key={s.id}
            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-sm"
          >
            {s.name}
            {s.parentCode && (
              <button
                onClick={() => copyParentCode(s.parentCode, s.name)}
                className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-700 hover:bg-sky-200"
                title={`家长报告码：${s.parentCode}，点击复制`}
              >
                家长报告
              </button>
            )}
            <button
              onClick={() => resetPwd(s.id, s.name)}
              className="text-xs text-slate-400 hover:text-sky-600"
              title="重置学生密码"
            >
              重置密码
            </button>
            <button
              onClick={() => delStudent(s.id)}
              className="text-slate-400 hover:text-rose-500"
              title="删除学生"
            >
              ✕
            </button>
          </span>
        ))}
      </div>

      <div className="mb-3 flex flex-col gap-2 rounded-xl bg-slate-50 p-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
            <button
              onClick={() => setShowImport(true)}
              className="shrink-0 whitespace-nowrap rounded-lg bg-indigo-500 px-3 py-2 text-sm font-bold text-white"
            >
              批量导入学生
            </button>
            <button
              onClick={() => {
                const ref = document.getElementById(`csv-${cls.id}`) as HTMLInputElement | null;
                ref?.click();
              }}
              className="shrink-0 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100"
            >
              📄 上传 CSV
            </button>
            <input
              id={`csv-${cls.id}`}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const rd = new FileReader();
                rd.onload = () => {
                  setNames(String(rd.result || ""));
                  setShowImport(true);
                };
                rd.readAsText(f, "utf-8");
                e.target.value = "";
              }}
            />
            <button
              onClick={() => {
                const tpl = "姓名,密码(可选)\n小明\n小红,123456";
                const blob = new Blob([tpl], { type: "text/csv;charset=utf-8" });
                const a = document.createElement("a");
                a.href = URL.createObjectURL(blob);
                a.download = `${cls.name}-学生名单模板.csv`;
                a.click();
                URL.revokeObjectURL(a.href);
              }}
              className="shrink-0 whitespace-nowrap text-xs text-slate-500 underline hover:text-slate-700"
            >
              下载 CSV 模板
            </button>
          </div>
          <span className="text-xs leading-relaxed text-slate-400">每行一个学生，支持「姓名,密码」，不填密码默认 123456；单次最多 200 人</span>
        </div>
        {showImport && (
          <textarea
            value={names}
            onChange={(e) => setNames(e.target.value)}
            rows={4}
            placeholder={"每行一个学生：\n小明\n小红,123456"}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
          />
        )}
        {showImport && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={importStudents}
              disabled={busy}
              className="shrink-0 whitespace-nowrap rounded-lg bg-indigo-500 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50"
            >
              {busy ? "导入中…" : "确认导入"}
            </button>
            <button
              onClick={() => { setShowImport(false); setNames(""); }}
              className="shrink-0 whitespace-nowrap text-sm text-slate-500 hover:underline"
            >
              取消
            </button>
          </div>
        )}
      </div>
      {msg && <p className="mb-2 mt-1 text-sm text-emerald-600">{msg}</p>}

      <AssignBlock clsId={cls.id} onChanged={onChanged} />
    </div>
  );
}

/** 能力评估 Tab：选择学生 → AI 生成能力评估报告 */
function AssessTab() {
  const [classes, setClasses] = useState<any[]>([]);
  const [classId, setClassId] = useState<number | null>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [studentId, setStudentId] = useState<number | null>(null);
  const [assessment, setAssessment] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    tapi("/api/teacher/classes").then((d) => {
      setClasses(d.classes || []);
      if (d.classes?.length) setClassId(d.classes[0].id);
    });
  }, []);

  useEffect(() => {
    if (classId === null) return;
    // 复用 classes API 获取班级下的学生列表
    tapi(`/api/teacher/classes`).then(async (d) => {
      const cls = (d.classes || []).find((c: any) => c.id === classId);
      setStudents(cls?.students || []);
      if (cls?.students?.length) setStudentId(cls.students[0].id);
      setAssessment(null);
    });
  }, [classId]);

  async function fetchAssessment() {
    if (!studentId) return;
    setLoading(true);
    setError("");
    setAssessment(null);
    try {
      const d = await tapi<any>(`/api/teacher/assessment/${studentId}`);
      if (d.ok === false) throw new Error(d.error || "评估失败");
      setAssessment({ ...d.assessment, studentName: students.find((s) => s.id === studentId)?.name || "" });
    } catch (e: any) {
      setError(e?.message || "AI 评估暂时不可用，请稍后重试");
    } finally {
      setLoading(false);
    }
  }

  const LEVEL_LABEL: Record<string, { label: string; color: string; bg: string }> = {
    "入门": { label: "入门", color: "text-emerald-600", bg: "bg-emerald-100" },
    "基础": { label: "基础", color: "text-sky-600", bg: "bg-sky-100" },
    "进阶": { label: "进阶", color: "text-amber-600", bg: "bg-amber-100" },
    "提高": { label: "提高", color: "text-orange-600", bg: "bg-orange-100" },
    "竞赛预备": { label: "竞赛预备", color: "text-rose-600", bg: "bg-rose-100" },
    beginner: { label: "入门", color: "text-emerald-600", bg: "bg-emerald-100" },
    intermediate: { label: "进阶", color: "text-amber-600", bg: "bg-amber-100" },
    advanced: { label: "提高", color: "text-orange-600", bg: "bg-orange-100" },
    expert: { label: "竞赛", color: "text-rose-600", bg: "bg-rose-100" },
  };
  const levelInfo = assessment?.level ? LEVEL_LABEL[assessment.level] || { label: assessment.level, color: "text-slate-600", bg: "bg-slate-100" } : null;
  const strengths = assessment?.strengths || [];
  const weaknesses = assessment?.weaknesses || [];
  const competition = assessment?.competition?.reason || (typeof assessment?.competition === "string" ? assessment.competition : "");
  const plan = Array.isArray(assessment?.plan) ? (assessment.plan as string[]).join("\n") : (assessment?.plan || "");
  const advice = assessment?.advice || "";
  const summary = assessment?.summary || "";

  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="font-black text-slate-800">学生能力评估</h3>
        <p className="mt-1 text-sm text-slate-500">AI 根据学生做题数据，综合评估当前能力水平、适合的竞赛方向和学习路径规划。</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <select
            value={classId ?? ""}
            onChange={(e) => setClassId(Number(e.target.value))}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            value={studentId ?? ""}
            onChange={(e) => setStudentId(Number(e.target.value))}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <button
            onClick={fetchAssessment}
            disabled={loading || !studentId}
            className="rounded-xl bg-[#ff7a45] px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:brightness-105 disabled:opacity-50"
          >
            {loading ? "AI 评估中…" : "生成评估报告"}
          </button>
        </div>
        {error && (
          <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-600">{error}</p>
        )}
      </div>

      {/* 加载中 */}
      {loading && (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-3 border-slate-200 border-t-[#ff7a45]" />
          <p className="text-sm text-slate-500">AI 正在分析学生的做题数据，请稍候…</p>
        </div>
      )}

      {/* 评估结果 */}
      {assessment && !loading && (
        <div className="space-y-4">
          {/* 能力等级 */}
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-lg font-black text-slate-800">{assessment.studentName} 的能力评估</h3>
              {levelInfo && (
                <span className={`rounded-full ${levelInfo.bg} px-3 py-1 text-sm font-bold ${levelInfo.color}`}>
                  {levelInfo.label}水平
                </span>
              )}
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-600">{assessment.summary}</p>
          </div>

          {/* 优势 */}
          {strengths.length > 0 && (
            <div className="rounded-2xl bg-white p-5 shadow-sm">
              <h4 className="flex items-center gap-2 font-black text-emerald-600">
                <span className="text-lg">💪</span> 优势项
              </h4>
              <ul className="mt-3 space-y-2">
                {strengths.map((s: string, i: number) => (
                  <li key={i} className="flex gap-2 text-sm text-slate-600">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 薄弱项 */}
          {weaknesses.length > 0 && (
            <div className="rounded-2xl bg-white p-5 shadow-sm">
              <h4 className="flex items-center gap-2 font-black text-rose-600">
                <span className="text-lg">📌</span> 需提升项
              </h4>
              <ul className="mt-3 space-y-2">
                {weaknesses.map((w: string, i: number) => (
                  <li key={i} className="flex gap-2 text-sm text-slate-600">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />
                    {w}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 竞赛推荐 */}
          {competition && (
            <div className="rounded-2xl bg-white p-5 shadow-sm">
              <h4 className="flex items-center gap-2 font-black text-sky-600">
                <span className="text-lg">🏆</span> 适合的竞赛方向
              </h4>
              <p className="mt-2 text-sm leading-6 text-slate-600">{competition}</p>
            </div>
          )}

          {/* 学习路径规划 */}
          {plan && (
            <div className="rounded-2xl bg-white p-5 shadow-sm">
              <h4 className="flex items-center gap-2 font-black text-indigo-600">
                <span className="text-lg">🗺️</span> 学习路径规划
              </h4>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{plan}</p>
            </div>
          )}

          {/* 老师建议 */}
          {advice && (
            <div className="rounded-2xl bg-amber-50 p-5 shadow-sm">
              <h4 className="flex items-center gap-2 font-black text-amber-700">
                <span className="text-lg">💡</span> 教学建议
              </h4>
              <p className="mt-2 text-sm leading-6 text-slate-600">{advice}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function GenTab() {
  const [form, setForm] = useState({
    knowledgePoint: "顺序结构",
    difficulty: 1,
    language: "cpp",
    type: "choice",
    examSys: "none",
    examLevel: 1,
    style: "story" as "story" | "luogu",
    lessonText: "",
    description: "",
  });
  const [counts, setCounts] = useState<Record<string, number>>({ choice: 15, multi: 10, judge: 10, program: 2 });
  const [classList, setClassList] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const [lessonFileName, setLessonFileName] = useState("");
  const [uploadErr, setUploadErr] = useState("");
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    tapi("/api/teacher/classes").then((d) => setClassList(d.classes || []));
  }, []);

  // 上传并解析教案/课件 → 文本填入 form.lessonText
  async function uploadLesson(file: File) {
    setUploading(true);
    setUploadErr("");
    setLessonFileName("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const resp = await fetch("/api/teacher/lesson-upload", {
        method: "POST",
        headers: { "x-teacher-token": token() },
        body: fd,
      });
      const j = await resp.json().catch(() => null);
      if (!resp.ok || !j?.ok) {
        setUploadErr(j?.error || "教案解析失败，请稍后再试");
        return;
      }
      setForm((f) => ({ ...f, lessonText: j.text || "" }));
      setLessonFileName(j.fileName || file.name);
    } catch (e: any) {
      setUploadErr(e?.message || "网络异常，上传失败");
    } finally {
      setUploading(false);
    }
  }
  const [status, setStatus] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [logs, setLogs] = useState<{ level: string; text: string }[]>([]);
  const logRef = React.useRef<HTMLDivElement>(null);
  const jobIdRef = React.useRef<number | null>(null);
  // 全局出题进度（供导航栏提示条 & GenTab 续接）
  const [jobState, setJobState] = useState<{
    running: boolean;
    status: string;
    insertedCount: number;
    jobId: number | null;
  }>({ running: false, status: "none", insertedCount: 0, jobId: null });

  useEffect(() => {
    tapi("/api/teacher/llm-status").then((d) => setStatus(d));
  }, []);

  // 日志自动滚动到底部
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [logs]);

  // 解析 job.log 为行数组
  function parseLog(raw: string | null | undefined): { level: string; text: string }[] {
    return (raw || "")
      .split("\n")
      .filter(Boolean)
      .map((line) => ({
        level: line.includes("✅") ? "ok" : line.includes("❌") ? "fail" : "info",
        text: line,
      }));
  }

  // 轮询任务状态：running 时续接日志；done/failed 展示最终结果
  const poll = React.useCallback(
    async (jobId?: number | null) => {
      const q = jobId ? `?jobId=${jobId}` : "";
      const d = await tapi(`/api/teacher/generate/status${q}`);
      const job = d?.job;
      if (!job) {
        setJobState({ running: false, status: "none", insertedCount: 0, jobId: null });
        setRunning(false);
        return;
      }
      jobIdRef.current = job.id;
      const isRunning = !!d?.running || job.status === "running";
      setJobState({
        running: isRunning,
        status: job.status,
        insertedCount: job.insertedCount || 0,
        jobId: job.id,
      });
      setLogs(parseLog(job.log));
      setRunning(isRunning);
      if (!isRunning) {
        setResult(
          job.status === "done"
            ? {
                ok: true,
                inserted: job.inserted || [],
                failures: job.failures || [],
                insertedCount: job.insertedCount || 0,
                failureCount: job.failureCount || 0,
              }
            : { ok: false, error: job.error || "出题任务失败，请重试" },
        );
      }
      return isRunning;
    },
    [],
  );

  // 进入出题页：自动续接上次任务状态
  useEffect(() => {
    let alive = true;
    let timer: any = null;
    (async () => {
      const isRunning = await poll();
      if (isRunning && alive) {
        timer = setInterval(async () => {
          const still = await poll(jobIdRef.current);
          if (!still && alive) clearInterval(timer);
        }, 2000);
      }
    })();
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, [poll]);

  // 比赛体系无数字级别，提交时省略 examLevel
  const isContest = categoryOfExamSys(form.examSys) === "contest";

  async function generate() {
    setRunning(true);
    setResult(null);
    setLogs([{ level: "info", text: "🚀 开始出题，验题流水线启动…" }]);
    try {
      const batchCounts = form.type === "all"
        ? counts
        : { [form.type]: counts[form.type as keyof typeof counts] };
      const total = Object.values(batchCounts).reduce((sum, value) => sum + (value || 0), 0);
      if (total < 1 || total > 40) {
        setResult({ ok: false, error: "本次题量需在 1～40 道之间，单类最多 20 道" });
        setRunning(false);
        return;
      }
      const resp = await fetch("/api/teacher/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-teacher-token": token() },
        body: JSON.stringify({
          ...form,
          type: form.type,
          batchCounts,
          examLevel: isContest ? undefined : form.examLevel,
        }),
      });
      const j = await resp.json().catch(() => null);
      if (!resp.ok || !j?.jobId) {
        setResult({ ok: false, error: j?.error || "出题请求失败，请稍后重试" });
        setRunning(false);
        return;
      }
      jobIdRef.current = j.jobId;
      setJobState((s) => ({ ...s, running: true, status: "running", jobId: j.jobId }));
      // 后台任务已异步启动，轮询续接日志
      let timer: any = setInterval(async () => {
        const still = await poll(jobIdRef.current);
        if (!still) clearInterval(timer);
      }, 2000);
      // 立即续接一次已有日志
      poll(jobIdRef.current);
    } catch (e: any) {
      setResult({ ok: false, error: "网络开小差啦，请稍后重试" });
      setRunning(false);
    }
  }

  // 切换出题页时若在途，同步给全局 jobState
  useEffect(() => {
    if (running) jobIdRef.current && poll(jobIdRef.current);
  }, [running, poll]);

  const logColor: Record<string, string> = {
    info: "text-slate-600",
    ok: "text-emerald-600 font-bold",
    fail: "text-rose-500 font-bold",
    done: "text-slate-800 font-black",
  };

  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-black text-slate-800">🤖 AI 出题引擎</h3>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500">
            {status === null
              ? "检测中…"
              : status.available === false
                ? "AI 不可用"
                : `${status.mode === "openai-compat" ? "已配置 LLM" : "平台默认模型"} · ${status.model}`}
          </span>
        </div>

        {status && status.available === false && (
          <div className="mb-4 rounded-xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600">
            ⚠️ AI 助手当前不可用（{status.billingIssue ? "欠费或额度已用完" : "未配置或无法连接"}），请
            {status.billingIssue ? "充值或" : ""}联系管理员检查 AI 配置后再出题。
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">知识点</label>
            <input
              value={form.knowledgePoint}
              onChange={(e) => setForm({ ...form, knowledgePoint: e.target.value })}
              placeholder="如：循环结构"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">难度</label>
            <select
              value={form.difficulty}
              onChange={(e) => setForm({ ...form, difficulty: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {[1, 2, 3, 4, 5].map((d) => (
                <option key={d} value={d}>
                  {DIFF_LABELS[d]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">语言</label>
            <select
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="cpp">C++</option>
              <option value="python">Python</option>
              <option value="both">C++ / Python</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">题型</label>
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="all">混合题型 · 分别设置题量</option>
              <option value="choice">单选题</option>
              <option value="multi">多选题</option>
              <option value="judge">判断题</option>
              <option value="program">编程题</option>
            </select>
          </div>
        </div>
        <div className="mt-3 rounded-xl bg-orange-50/70 p-3">
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-bold text-slate-600">自定义题目数量</label>
            <span className="text-xs text-slate-500">客观题每种 0～20 道，编程题最多 10 道，合计最多 40 道</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(["choice", "multi", "judge", "program"] as const).map((type) => {
              const enabled = form.type === "all" || form.type === type;
              return <label key={type} className={enabled ? "text-xs font-semibold text-slate-600" : "text-xs text-slate-400"}>
                {TYPE_LABEL[type]}
                <input type="number" min={form.type === "all" ? 0 : 1} max={type === "program" ? 10 : 20} disabled={!enabled} value={counts[type]}
                  onChange={(e) => setCounts((old) => ({ ...old, [type]: Math.min(type === "program" ? 10 : 20, Math.max(0, Number(e.target.value))) }))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-400" />
              </label>;
            })}
          </div>
          <p className="mt-2 text-xs leading-5 text-slate-500">生成并通过验证的题目可勾选后组成一套试卷，立即发布或定时发布；题目仍保留在题库中供下次复用。</p>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">
              对标体系（可选）
            </label>
            <select
              value={form.examSys}
              onChange={(e) => setForm({ ...form, examSys: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="none">不对标（常规课 · 通用难度）</option>
              <optgroup label="考级 · 集训">
                <option value="gesp-cpp">GESP-C++（CCF）</option>
                <option value="gesp-python">GESP-Python（CCF）</option>
                <option value="cle-cpp">CLE-C++（电子学会）</option>
                <option value="cle-py">CLE-Python（电子学会）</option>
              </optgroup>
              <optgroup label="比赛 · 竞赛集训">
                <option value="csp-j">CSP-J 入门组</option>
                <option value="csp-s">CSP-S 提高组</option>
                <option value="noip">NOIP 信息学奥赛</option>
                <option value="lanqiao">蓝桥杯青少组</option>
              </optgroup>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">级别</label>
            <select
              value={isContest ? 0 : form.examLevel}
              onChange={(e) => setForm({ ...form, examLevel: Number(e.target.value) })}
              disabled={isContest}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-60"
            >
              {isContest ? (
                <option value={0}>不适用（比赛无级别）</option>
              ) : (
                (() => {
                  const max = form.examSys === "cle-cpp" ? 10 : form.examSys === "cle-py" ? 6 : 8;
                  return Array.from({ length: max }, (_, i) => i + 1).map((lv) => (
                    <option key={lv} value={lv}>
                      {lv} 级
                    </option>
                  ));
                })()
              )}
            </select>
          </div>
        </div>
        {/* 出题风格：故事化 / 洛谷竞赛风格 */}
        <div className="mt-4">
          <label className="block text-xs font-bold text-slate-500 mb-2">出题风格</label>
          <div className="inline-flex flex-wrap gap-1 rounded-full bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setForm({ ...form, style: "story" })}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                form.style === "story" ? "bg-orange-500 text-white shadow" : "text-slate-600 hover:bg-white"
              }`}
            >
              🎨 故事化（情境有趣）
            </button>
            <button
              type="button"
              onClick={() => setForm({ ...form, style: "luogu" })}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                form.style === "luogu" ? "bg-blue-600 text-white shadow" : "text-slate-600 hover:bg-white"
              }`}
            >
              🏆 洛谷风格（竞赛题）
            </button>
          </div>
          {form.style === "luogu" && (
            <div className="mt-2 text-xs leading-relaxed text-slate-400">
              仿洛谷竞赛题感：题干简洁严谨，编程题分节呈现（题目描述 / 输入输出 / 数据范围）。题目为 AI 原创，仅借鉴题型风格与严谨表达，不复制洛谷真题。
            </div>
          )}
        </div>
        {/* 教案/课件上传 + 教学描述（可选） */}
        <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-3">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500">
              📄 教案 / 课件（可选，上传后据当堂课内容出题）
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadLesson(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="rounded-full bg-sky-500 px-3 py-1 text-xs font-bold text-white hover:bg-sky-600 disabled:opacity-50"
            >
              {uploading ? "解析中…" : "选择文件"}
            </button>
            {lessonFileName && (
              <span className="text-xs font-bold text-emerald-600">✓ {lessonFileName}</span>
            )}
            {form.lessonText && (
              <button
                type="button"
                onClick={() => {
                  setForm({ ...form, lessonText: "" });
                  setLessonFileName("");
                }}
                className="text-xs text-slate-400 underline hover:text-slate-600"
              >
                清除
              </button>
            )}
          </div>
          <p className="mb-2 text-[11px] text-slate-400">
            支持 PDF / Word(doc,docx) / PPT(ppt,pptx) / TXT / MD，≤20MB；解析出文字后可在下方编辑。
          </p>
          {uploadErr && <p className="mb-2 text-xs font-bold text-rose-500">{uploadErr}</p>}
          {form.lessonText && (
            <textarea
              value={form.lessonText}
              onChange={(e) => setForm({ ...form, lessonText: e.target.value })}
              rows={5}
              className="mb-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs"
              placeholder="教案解析文本（可编辑）"
            />
          )}
          <label className="mb-1 block text-xs font-bold text-slate-500">📝 教学描述（可选）</label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            rows={2}
            placeholder="如：本堂课讲了 for 循环打印图形，出几道由易到难的打印三角形/矩形题"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          />
        </div>
        <p className="mt-3 flex items-center justify-between text-xs text-slate-400">
          <span>出题会经过：结构校验 → 沙箱实跑 → 难度超纲检测，全部通过才入库。</span>
          <span>耗时约 1~3 分钟</span>
        </p>
        <button
          onClick={generate}
          disabled={running || (status !== null && status.available === false)}
          className="mt-3 w-full rounded-xl bg-slate-900 py-3 font-black text-white hover:opacity-90 disabled:opacity-50"
        >
          {running ? "🤖 正在生成并验证，请稍候…" : "🚀 开始智能出题"}
        </button>
      </div>

      {/* 实时验题日志 */}
      {(running || logs.length > 0) && (
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-black text-slate-800">📜 验题实时日志</h3>
            {running && (
              <span className="flex items-center gap-1 text-xs text-slate-400">
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                验题中
              </span>
            )}
          </div>
          <div
            ref={logRef}
            className="max-h-72 overflow-y-auto rounded-xl bg-slate-900 p-4 font-mono text-xs leading-6"
          >
            {logs.map((l, i) => (
              <div
                key={i}
                className={
                  l.level === "ok"
                    ? "text-emerald-400"
                    : l.level === "fail"
                      ? "text-rose-400"
                      : l.level === "done"
                        ? "text-amber-300 font-bold"
                        : "text-slate-300"
                }
              >
                {l.text}
              </div>
            ))}
            {running && (
              <div className="mt-1 animate-pulse text-slate-500">▍</div>
            )}
          </div>
          <p className={`mt-2 text-xs ${logColor}`}>
            ✓ 绿色 = 通过入库　✗ 红色 = 被打回重生　可在此看到每道题的真实验题进度
          </p>
        </div>
      )}

      {result && !result.ok && (
        <div className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-600">
          {result.error}
        </div>
      )}
      {result?.ok && (
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <p className="font-black text-emerald-600">
            ✅ 成功入库 {result.insertedCount} 道题
            {result.failureCount > 0 && (
              <span className="ml-2 text-rose-500">，{result.failureCount} 道验证未通过</span>
            )}
          </p>
          <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto text-xs text-slate-500">
            {result.inserted.map((q: any, i: number) => (
              <li key={i} className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">#{q.id || i + 1}</span>
                <span className="rounded bg-blue-100 px-1.5 py-0.5 font-bold text-blue-600">
                  {TYPE_LABEL[q.type]}
                </span>
                <span>{q.title}</span>
                <span className="text-slate-400">· 难度{q.difficulty ?? "?"}</span>
                {q.exam_ref && (
                  <span className="rounded-full bg-amber-50 px-1.5 py-0.5 font-bold text-amber-600">
                    {q.exam_ref}
                  </span>
                )}
              </li>
            ))}
            {result.failures.map((f: any, i: number) => (
              <li key={`f${i}`} className="text-rose-500">
                ❌ [{TYPE_LABEL[f.type]}] {f.title || "(无标题)"} — {f.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      {result?.ok && Array.isArray(result.inserted) && result.inserted.some((q: any) => q.id) && (
        <GeneratedPaper questions={result.inserted} classes={classList} knowledgePoint={form.knowledgePoint} />
      )}
    </section>
  );
}

function BankTab() {
  const [list, setList] = useState<any[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [fType, setFType] = useState("all");
  const [fKp, setFKp] = useState("");
  const [fText, setFText] = useState("");
  const [kpOptions, setKpOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  async function load(type = fType, kp = fKp, text = fText) {
    setLoading(true);
    setLoadError("");
    try {
      const params = new URLSearchParams();
      if (type !== "all") params.set("type", type);
      if (kp.trim()) params.set("kp", kp.trim());
      if (text.trim()) params.set("q", text.trim());
      const d = await tapi(`/api/teacher/questions?${params.toString()}`);
      const questions = d.questions || [];
      setList(questions);
      setChecked(new Set());
      if (!type || type === "all" || !kp) {
        setKpOptions((old) => Array.from(new Set([...old, ...questions.map((q: any) => q.knowledge_point).filter(Boolean)])).sort() as string[]);
      }
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  const refresh = () => load();
  useEffect(() => {
    load("all", "", "");
    // 题库筛选由老师主动触发，避免每次输入都请求。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openDetail(id: number) {
    setDetailLoading(true);
    setDetail(null);
    try {
      const d = await tapi(`/api/teacher/questions/${id}`);
      if (d.ok) setDetail(d.question);
    } finally {
      setDetailLoading(false);
    }
  }

  async function del(id: number) {
    if (confirm("确定删除这道题吗？")) {
      await tapi(`/api/teacher/questions/${id}`, { method: "DELETE" });
      refresh();
    }
  }

  /** 切换单题可见性：放入/移出自由练习池 */
  async function toggleVisibility(id: number, next: "public" | "private") {
    setBusy(true);
    try {
      await tapi(`/api/teacher/questions/${id}/visibility`, {
        method: "POST",
        body: JSON.stringify({ visibility: next }),
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  /** 批量切换勾选题目的可见性 */
  async function batchVisibility(next: "public" | "private") {
    if (checked.size === 0) return;
    const verb = next === "public" ? "放入练习池" : "移出练习池";
    if (!confirm(`确定把勾选的 ${checked.size} 道题${verb}吗？`)) return;
    setBusy(true);
    try {
      await Promise.all(
        Array.from(checked).map((id) =>
          tapi(`/api/teacher/questions/${id}/visibility`, {
            method: "POST",
            body: JSON.stringify({ visibility: next }),
          })
        )
      );
      setChecked(new Set());
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function toggleCheck(id: number) {
    setChecked((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }
  const allChecked = list.length > 0 && checked.size === list.length;
  function toggleAll() {
    setChecked(allChecked ? new Set() : new Set(list.map((q) => q.id)));
  }

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-black text-slate-800">题库（{list.length} 题）</h3>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">
            {checked.size > 0 ? `已选 ${checked.size} 题` : "🔒 私有＝学生不可见，📖 练习池＝学生可自由练"}
          </span>
          <button
            disabled={busy || checked.size === 0}
            onClick={() => batchVisibility("public")}
            className="rounded-full bg-emerald-100 px-3 py-1 font-bold text-emerald-700 disabled:opacity-40"
          >
            📖 批量放入练习池
          </button>
          <button
            disabled={busy || checked.size === 0}
            onClick={() => batchVisibility("private")}
            className="rounded-full bg-slate-100 px-3 py-1 font-bold text-slate-600 disabled:opacity-40"
          >
            🔒 批量移出
          </button>
        </div>
      </div>
      <div className="mb-4 rounded-2xl border border-blue-100 bg-blue-50/50 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-slate-700">知识点索引</p>
          <span className="text-xs text-slate-500">当前结果 {list.length} 题 · 点击筛选查看</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-[140px_1fr_1fr_auto]">
          <select value={fType} onChange={(e) => setFType(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
            <option value="all">全部题型</option><option value="choice">单选题</option><option value="multi">多选题</option><option value="judge">判断题</option><option value="program">编程题</option>
          </select>
          <input value={fKp} onChange={(e) => setFKp(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()} list="bank-knowledge-points" placeholder="输入或选择知识点，如：循环" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" />
          <datalist id="bank-knowledge-points">{kpOptions.map((kp) => <option key={kp} value={kp} />)}</datalist>
          <input value={fText} onChange={(e) => setFText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()} placeholder="标题 / 题干关键词" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" />
          <div className="flex gap-2">
            <button onClick={() => load()} disabled={loading} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{loading ? "查询中…" : "筛选"}</button>
            <button onClick={() => { setFType("all"); setFKp(""); setFText(""); load("all", "", ""); }} className="rounded-lg bg-white px-3 py-2 text-sm text-slate-600">清空</button>
          </div>
        </div>
        {kpOptions.length > 0 && <div className="mt-2 flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">{kpOptions.map((kp) => <button key={kp} onClick={() => { setFKp(kp); load(fType, kp, fText); }} className={`rounded-full px-2.5 py-1 text-xs ${fKp === kp ? "bg-blue-600 text-white" : "bg-white text-blue-700"}`}>{kp}</button>)}</div>}
      </div>
      {loadError && <div className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">题库加载失败：{loadError}<button onClick={() => load()} className="ml-2 font-bold underline">重试</button></div>}
      {!loading && !loadError && list.length === 0 && <p className="mb-3 rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">这个知识点或筛选条件下还没有题目，可以清空筛选或先去 AI 出题。</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-slate-400">
              <th className="py-2 pr-2">
                <input
                  type="checkbox"
                  checked={allChecked}
                  onChange={toggleAll}
                  aria-label="全选"
                  className="h-4 w-4"
                />
              </th>
              <th className="py-2 pr-3">题型</th>
              <th className="py-2 pr-3">难度</th>
              <th className="py-2 pr-3">知识点</th>
              <th className="py-2 pr-3">对标考级</th>
              <th className="py-2 pr-3">题目</th>
              <th className="py-2 pr-3">可见性</th>
              <th className="py-2 pr-3">正确率</th>
              <th className="py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {list.map((q) => {
              const isPublic = q.visibility === "public";
              return (
              <tr key={q.id} className="border-b last:border-0">
                <td className="py-2 pr-2">
                  <input
                    type="checkbox"
                    checked={checked.has(q.id)}
                    onChange={() => toggleCheck(q.id)}
                    aria-label={`选择 ${q.title}`}
                    className="h-4 w-4"
                  />
                </td>
                <td className="py-2 pr-3">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">
                    {TYPE_LABEL[q.type]}
                  </span>
                </td>
                <td className="py-2 pr-3 text-amber-600">{DIFF_LABELS[q.difficulty]}</td>
                <td className="py-2 pr-3 text-slate-500">{q.knowledge_point}</td>
                <td className="py-2 pr-3">
                  {q.exam_ref ? (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-600">
                      {q.exam_ref}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-300">—</span>
                  )}
                </td>
                <td className="py-2 pr-3 font-medium text-slate-700">{q.title}</td>
                <td className="py-2 pr-3">
                  {isPublic ? (
                    <button
                      disabled={busy}
                      onClick={() => toggleVisibility(q.id, "private")}
                      title="点击移出练习池（学生将无法在自由练习看到）"
                      className="whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-40"
                    >
                      📖 练习池
                    </button>
                  ) : (
                    <button
                      disabled={busy}
                      onClick={() => toggleVisibility(q.id, "public")}
                      title="点击放入自由练习池（学生可自由刷）"
                      className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-500 hover:bg-slate-200 disabled:opacity-40"
                    >
                      🔒 私有
                    </button>
                  )}
                </td>
                <td className="py-2 pr-3">
                  {q.accuracy === null ? "—" : `${q.accuracy}%`}
                  <span className="ml-1 text-xs text-slate-400">({q.correct_count}/{q.submit_count})</span>
                </td>
                <td className="py-2">
                  <button
                    onClick={() => openDetail(q.id)}
                    className="mr-3 text-blue-600 hover:underline"
                  >
                    预览
                  </button>
                  <button onClick={() => del(q.id)} className="text-rose-500 hover:underline">
                    删除
                  </button>
                </td>
              </tr>
              );
            })}
            {list.length === 0 && (
              <tr>
                <td colSpan={9} className="py-8 text-center text-slate-400">
                  题库是空的，去「AI 出题」生成吧！
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 题目只读详情弹窗 */}
      {detailLoading && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setDetailLoading(false)}
        >
          <div className="rounded-2xl bg-white p-6 text-sm text-slate-500">题目加载中…</div>
        </div>
      )}
      {detail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setDetail(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-700">
                    {TYPE_LABEL[detail.type]}
                  </span>
                  <span className="text-xs text-amber-600">
                    难度 {DIFF_LABELS[detail.difficulty]}
                  </span>
                  <span className="text-xs text-slate-400">
                    {detail.language === "both"
                      ? "C++/Python"
                      : detail.language === "python"
                        ? "Python"
                        : "C++"}
                  </span>
                  <span className="text-xs text-slate-400">知识点：{detail.knowledge_point}</span>
                  {detail.exam_ref && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-600">
                      🏅 {detail.exam_ref}
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      detail.visibility === "public"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {detail.visibility === "public" ? "📖 练习池（学生可自由练）" : "🔒 私有（仅布置任务可见）"}
                  </span>
                </div>
                <h4 className="text-lg font-black text-slate-800">{detail.title}</h4>
              </div>
              <button
                onClick={() => setDetail(null)}
                className="shrink-0 rounded-full px-3 py-1 text-slate-400 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            {/* 题面 */}
            <div className="mb-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-7 text-slate-700">
              {detail.stem}
            </div>

            {/* 选择题选项 + 答案 */}
            {(detail.type === "choice" || detail.type === "multi") && detail.options?.length > 0 && (
              <div className="mb-4 space-y-1 text-sm">
                {detail.options.map((opt: string, i: number) => {
                  const letter = String.fromCharCode(65 + i);
                  const isAns = normalizeAnswer(detail.answer, detail.type).includes(letter) || detail.answer === opt;
                  return (
                    <div
                      key={i}
                      className={`rounded-lg px-3 py-2 ${
                        isAns ? "bg-emerald-50 font-bold text-emerald-700" : "bg-slate-50 text-slate-600"
                      }`}
                    >
                      {letter}. {opt} {isAns && "✓ 正确答案"}
                    </div>
                  );
                })}
              </div>
            )}
            {detail.type === "judge" && (
              <div className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-700">
                正确答案：{detail.answer === "true" || detail.answer === "正确" ? "✓ 正确" : "✗ 错误"}
              </div>
            )}

            {/* 编程题：样例 + 用例数 + 参考代码 */}
            {detail.type === "program" && (
              <>
                <div className="mb-2 text-xs font-bold text-slate-500">
                  测试用例（{detail.sample_count} 组，含样例）· 时间限制 {detail.time_limit_ms}ms
                </div>
                <div className="mb-4 space-y-2">
                  {detail.test_cases?.slice(0, 3).map((c: any, i: number) => (
                    <div key={i} className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-slate-900 p-2 text-slate-200">
                        <div className="mb-1 text-slate-400">输入 {i + 1}</div>
                        <pre className="whitespace-pre-wrap font-mono">{c.input}</pre>
                      </div>
                      <div className="rounded-lg bg-slate-900 p-2 text-slate-200">
                        <div className="mb-1 text-slate-400">输出 {i + 1}</div>
                        <pre className="whitespace-pre-wrap font-mono">{c.output}</pre>
                      </div>
                    </div>
                  ))}
                  {detail.sample_count > 3 && (
                    <div className="text-xs text-slate-400">… 其余 {detail.sample_count - 3} 组用例略</div>
                  )}
                </div>
                <div className="mb-1 text-xs font-bold text-slate-500">参考代码（AI 生成，已通过沙箱验证）</div>
                <pre className="mb-4 overflow-x-auto rounded-xl bg-slate-900 p-4 font-mono text-xs leading-6 text-emerald-200">
                  {detail.reference_code}
                </pre>
              </>
            )}

            {/* 解析 */}
            {detail.analysis && (
              <>
                <div className="mb-1 text-xs font-bold text-slate-500">解析 / 参考思路</div>
                <div className="whitespace-pre-wrap rounded-xl bg-amber-50 p-4 text-sm leading-7 text-slate-700">
                  {detail.analysis}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function DataTab() {
  const [classes, setClasses] = useState<any[]>([]);
  const [classId, setClassId] = useState<number | null>(null);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    tapi("/api/teacher/classes").then((d) => {
      setClasses(d.classes || []);
      if (d.classes?.length) setClassId(d.classes[0].id);
    });
  }, []);

  useEffect(() => {
    if (classId === null) return;
    tapi(`/api/teacher/class-stats/${classId}`).then((d) => setData(d));
  }, [classId]);

  return (
    <>
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-3">
        <h3 className="font-black text-slate-800">班级数据</h3>
        <select
          value={classId ?? ""}
          onChange={(e) => setClassId(Number(e.target.value))}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {data && data.summary && (
        <div className="mb-4 grid grid-cols-3 gap-3">
          <Card label="学生总数" value={data.summary.total} />
          <Card label="已开始做题" value={data.summary.allSolved} />
          <Card label="正确率≥60%" value={data.summary.solvedStudents} />
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-slate-400">
              <th className="py-2 pr-3">姓名</th>
              <th className="py-2 pr-3">做题数</th>
              <th className="py-2 pr-3">正确率</th>
              <th className="py-2">卡题/需关注</th>
            </tr>
          </thead>
          <tbody>
            {data?.students?.map((s: any) => (
              <tr key={s.studentId} className="border-b last:border-0 align-top">
                <td className="py-2 pr-3 font-bold text-slate-700">{s.name}</td>
                <td className="py-2 pr-3">{s.totalProblem}</td>
                <td className="py-2 pr-3">
                  <span
                    className={`font-bold ${
                      s.accuracy >= 60 ? "text-emerald-600" : s.accuracy >= 40 ? "text-amber-500" : "text-rose-500"
                    }`}
                  >
                    {s.accuracy}%
                  </span>
                </td>
                <td className="py-2 text-xs text-slate-500">
                  {s.stuckQuestions.length === 0 && s.wrongQuestions.length === 0 ? (
                    <span className="text-emerald-500">表现良好 👍</span>
                  ) : (
                    <div className="space-y-1">
                      {s.stuckQuestions.map((sq: any) => (
                        <div key={sq.id} className="text-rose-500">
                          卡题：{sq.title}（求助{sq.level >= 1 ? "较深" : ""}·{sq.stuck_rounds}轮）
                        </div>
                      ))}
                      {s.wrongQuestions.slice(0, 2).map((w: any) => (
                        <div key={w.id} className="text-amber-500">
                          常错：{w.title}（试了{w.tries}次）
                        </div>
                      ))}
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {data && data.students?.length === 0 && (
              <tr>
                <td colSpan={4} className="py-8 text-center text-slate-400">
                  该班暂无学生
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
    <LearningAnalytics classId={classId} />
    </>
  );
}

function Card({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3 text-center">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="text-2xl font-black text-slate-800">{value}</p>
    </div>
  );
}