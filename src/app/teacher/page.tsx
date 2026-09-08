"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DIFF_LABELS, LANG_LABELS } from "@/lib/constants";
import { api as req } from "@/lib/client";
import { BrandLogo, BRAND_NAME } from "@/components/brand";

const TYPE_LABEL: Record<string, string> = {
  choice: "单选",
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
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-2">
            {/* Logo 位（占位）：明天替换为真实 logo 图片 */}
            <BrandLogo size={34} variant="light" />
            <h1 className="font-black">{BRAND_NAME} · 教师工作台</h1>
          </div>
          <button
            onClick={() => {
              localStorage.removeItem("oj_teacher");
              router.replace("/teacher/login");
            }}
            className="rounded-full bg-white/10 px-4 py-1.5 text-sm hover:bg-white/20"
          >
            退出
          </button>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-5 py-5">
        <div className="mb-4 flex gap-2">
          {(
            [
              ["class", "👥 班级与学生"],
              ["gen", "🤖 AI 出题"],
              ["bank", "🗂 题库管理"],
              ["data", "📊 班级数据"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`rounded-xl px-4 py-2 text-sm font-bold ${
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
        {tab === "data" && <DataTab />}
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

  async function importStudents() {
    const list = names
      .split(/[\n,，;；、]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!list.length) return;
    await tapi(`/api/teacher/classes/${cls.id}/students`, {
      method: "POST",
      body: JSON.stringify({ names: list }),
    });
    setNames("");
    setMsg(`成功导入 ${list.length} 名学生`);
    setTimeout(() => setMsg(""), 2500);
    onChanged();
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
      /* ignore */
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
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-black text-slate-800">
          {cls.name}
          <span className="ml-2 text-xs font-normal text-slate-400">
            {cls.studentCount} 名学生
          </span>
        </h3>
        <div className="flex items-center gap-2">
          <button
            onClick={() => cls.code && copyCode(cls.code)}
            title="复制班级码发给学生"
            className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-sm font-bold text-amber-700 hover:bg-amber-200"
          >
            <span>班级码</span>
            <span className="tracking-wider">{cls.code}</span>
            <span className="text-xs font-normal opacity-70">⧉</span>
          </button>
          <button onClick={delClass} className="text-sm text-rose-500 hover:underline">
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
            <button
              onClick={() => delStudent(s.id)}
              className="text-slate-400 hover:text-rose-500"
            >
              ✕
            </button>
          </span>
        ))}
      </div>

      <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2">
        <textarea
          value={names}
          onChange={(e) => setNames(e.target.value)}
          rows={2}
          placeholder="粘贴学生姓名，用逗号/换行分隔。例如：小明,小红,小刚"
          className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none"
        />
        <button
          onClick={importStudents}
          className="rounded-lg bg-indigo-500 px-3 py-2 text-sm font-bold text-white"
        >
          批量导入
        </button>
      </div>
      {msg && <p className="mt-2 text-sm text-emerald-600">{msg}</p>}
    </div>
  );
}

function GenTab() {
  const [form, setForm] = useState({
    knowledgePoint: "顺序结构",
    difficulty: 1,
    language: "cpp",
    type: "all",
  });
  const [status, setStatus] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    tapi("/api/teacher/llm-status").then((d) => setStatus(d));
  }, []);

  async function generate() {
    setRunning(true);
    setResult(null);
    try {
      const d = await tapi("/api/teacher/generate", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setResult(d);
    } finally {
      setRunning(false);
    }
  }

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
              <option value="all">全部（单选15+判断10+编程2）</option>
              <option value="choice">单选 ×15</option>
              <option value="judge">判断 ×10</option>
              <option value="program">编程 ×2</option>
            </select>
          </div>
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
          <ul className="mt-3 space-y-1 text-xs text-slate-500 max-h-64 overflow-y-auto">
            {result.inserted.map((q: any, i: number) => (
              <li key={i}>
                [{TYPE_LABEL[q.type]}] {q.title}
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
    </section>
  );
}

function BankTab() {
  const [list, setList] = useState<any[]>([]);
  const refresh = () => tapi("/api/teacher/questions").then((d) => setList(d.questions || []));
  useEffect(() => {
    refresh();
  }, []);

  async function del(id: number) {
    if (confirm("确定删除这道题吗？")) {
      await tapi(`/api/teacher/questions/${id}`, { method: "DELETE" });
      refresh();
    }
  }

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <h3 className="mb-3 font-black text-slate-800">题库（{list.length} 题）</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-slate-400">
              <th className="py-2 pr-3">题型</th>
              <th className="py-2 pr-3">难度</th>
              <th className="py-2 pr-3">知识点</th>
              <th className="py-2 pr-3">题目</th>
              <th className="py-2 pr-3">正确率</th>
              <th className="py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {list.map((q) => (
              <tr key={q.id} className="border-b last:border-0">
                <td className="py-2 pr-3">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">
                    {TYPE_LABEL[q.type]}
                  </span>
                </td>
                <td className="py-2 pr-3 text-amber-600">{DIFF_LABELS[q.difficulty]}</td>
                <td className="py-2 pr-3 text-slate-500">{q.knowledge_point}</td>
                <td className="py-2 pr-3 font-medium text-slate-700">{q.title}</td>
                <td className="py-2 pr-3">
                  {q.accuracy === null ? "—" : `${q.accuracy}%`}
                  <span className="ml-1 text-xs text-slate-400">({q.correct_count}/{q.submit_count})</span>
                </td>
                <td className="py-2">
                  <button onClick={() => del(q.id)} className="text-rose-500 hover:underline">
                    删除
                  </button>
                </td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  题库是空的，去「AI 出题」生成吧！
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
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