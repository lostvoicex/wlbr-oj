"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
import { api } from "@/lib/client";

/* ============================= 类型 ============================= */
type Teacher = {
  id: number;
  username: string;
  name: string;
  active: boolean;
  classCount: number;
  studentCount: number;
};

type Overview = {
  teacherCount: number;
  classCount: number;
  studentCount: number;
  questionCount: number;
  totalSubmissions: number;
  activeToday: number;
  activeWeek: number;
};

type TeacherRow = {
  id: number;
  username: string;
  name: string;
  active: boolean;
  classCount: number;
  studentCount: number;
  questionCount: number;
  lastQuestionAt: string | null;
  lastActivityAt: string | null;
};

type QuestionRow = {
  id: number;
  title: string;
  type: string;
  language: string;
  difficulty: number;
  knowledge_point: string;
  createdAt: string;
  teacherId: number | null;
  teacherName: string;
  submitCount: number;
  correctCount: number;
  overallAccuracy: number;
  classes: {
    classId: number;
    className: string;
    studentCount: number;
    attempted: number;
    coverage: number;
    accuracy: number;
  }[];
};

/* ============================= 工具 ============================= */
const fmtTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("zh-CN", { hour12: false }) : "—";

function fmtDate(iso?: string) {
  return iso ? new Date(iso).toLocaleDateString("zh-CN") : "";
}

/* ============================= 主页面 ============================= */
export default function AdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"overview" | "teachers">("overview");
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("oj_admin")) {
      router.replace("/admin/login");
    } else {
      setAuthed(true);
    }
  }, [router]);

  if (!authed) return null;

  return (
    <div className="min-h-screen bg-[#faf7f2]">
      <header className="bg-white border-b sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BrandLogo size={34} />
            <span className="font-bold text-gray-800">{BRAND_NAME} · 管理员</span>
          </div>
          <div className="flex items-center gap-1 text-sm">
            <TabBtn active={tab === "overview"} onClick={() => setTab("overview")}>
              全局看板
            </TabBtn>
            <TabBtn active={tab === "teachers"} onClick={() => setTab("teachers")}>
              教师账号
            </TabBtn>
            <button
              onClick={() => {
                localStorage.removeItem("oj_admin");
                router.push("/admin/login");
              }}
              className="ml-3 text-gray-500 hover:text-gray-700 font-medium"
            >
              退出
            </button>
          </div>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6">
        {tab === "overview" ? <OverviewTab /> : <TeachersTab />}
      </main>
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-full text-sm font-semibold transition ${
        active ? "bg-[#3b82f6] text-white" : "text-gray-500 hover:text-gray-700"
      }`}
    >
      {children}
    </button>
  );
}

const adminReq = (url: string) => {
  const t = localStorage.getItem("oj_admin") || "";
  return api<any>(url, { headers: { "x-admin-token": t } });
};

/* ============================= 全局看板 ============================= */
function OverviewTab() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [loadErr, setLoadErr] = useState(false);
  const [loading, setLoading] = useState(true);

  // 教师下钻
  const [activeTeacher, setActiveTeacher] = useState<number | null>(null);
  const [detailMap, setDetailMap] = useState<Record<number, any>>({});
  const [detailErr, setDetailErr] = useState<Record<number, boolean>>({});
  // 题目展开
  const [openQ, setOpenQ] = useState<Record<number, boolean>>({});

  const load = useCallback(async () => {
    setLoadErr(false);
    try {
      const [o, t, q] = await Promise.all([
        adminReq("/api/admin/overview"),
        adminReq("/api/admin/overview/teachers"),
        adminReq("/api/admin/overview/questions"),
      ]);
      if (o.ok) setOverview(o.overview);
      if (t.ok) setTeachers(t.teachers || []);
      if (q.ok) setQuestions(q.questions || []);
      if (!o.ok && !t.ok && !q.ok) setLoadErr(true);
    } catch {
      setLoadErr(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleTeacher(id: number) {
    if (activeTeacher === id) {
      setActiveTeacher(null); // 收起
      return;
    }
    setActiveTeacher(id);
    if (!detailMap[id] && !detailErr[id]) {
      try {
        const d = await adminReq(`/api/admin/overview/teachers/${id}`);
        if (d.ok) setDetailMap((m) => ({ ...m, [id]: d }));
        else setDetailErr((m) => ({ ...m, [id]: true }));
      } catch {
        setDetailErr((m) => ({ ...m, [id]: true }));
      }
    }
  }

  if (loading) return <div className="py-20 text-center text-gray-400">看板加载中…</div>;
  if (loadErr)
    return (
      <div className="py-20 text-center">
        <div className="text-gray-500 mb-3">🌧️ 网络开小差啦</div>
        <button onClick={load} className="rounded-full bg-[#3b82f6] px-6 py-2 text-white font-bold">
          点我重试
        </button>
      </div>
    );

  return (
    <div className="space-y-6">
      {/* ---------- 全局总览卡片 ---------- */}
      <Section title="全局总览">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
          <Stat title="教师总数" value={overview?.teacherCount ?? 0} />
          <Stat title="班级总数" value={overview?.classCount ?? 0} />
          <Stat title="学生总数" value={overview?.studentCount ?? 0} />
          <Stat title="题库题目" value={overview?.questionCount ?? 0} />
          <Stat title="累计提交" value={overview?.totalSubmissions ?? 0} />
          <Stat title="今日活跃" value={overview?.activeToday ?? 0} accent />
          <Stat title="本周活跃" value={overview?.activeWeek ?? 0} accent />
        </div>
      </Section>

      {/* ---------- 教师维度 ---------- */}
      <Section title="教师维度">
        <div className="space-y-3">
          {teachers.length === 0 && <p className="text-sm text-gray-400">暂无教师</p>}
          {teachers.map((t) => (
            <TeacherRowCard
              key={t.id}
              t={t}
              expanded={activeTeacher === t.id}
              onToggle={() => toggleTeacher(t.id)}
              detail={detailMap[t.id]}
              detailErr={detailErr[t.id]}
            />
          ))}
        </div>
      </Section>

      {/* ---------- 题目维度 ---------- */}
      <Section title="题目维度">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-400 border-b">
                <th className="px-3 py-2">题目</th>
                <th className="px-2 py-2">类型</th>
                <th className="px-2 py-2">难度</th>
                <th className="px-2 py-2">语言</th>
                <th className="px-2 py-2">归属教师</th>
                <th className="px-2 py-2">创建时间</th>
                <th className="px-3 py-2 text-right">整体正确率</th>
              </tr>
            </thead>
            <tbody>
              {questions.map((q) => (
                <QuestionRows key={q.id} q={q} open={!!openQ[q.id]} onToggle={() => setOpenQ((m) => ({ ...m, [q.id]: !m[q.id] }))} />
              ))}
              {questions.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-gray-400">
                    题库暂无题目
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

/* ---------- 子组件 ---------- */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-card border shadow-sm p-5">
      <h2 className="font-bold text-gray-800 mb-4">{title}</h2>
      {children}
    </section>
  );
}

function Stat({ title, value, accent }: { title: string; value: number; accent?: boolean }) {
  return (
    <div className={`rounded-card border p-3 ${accent ? "bg-[#fff7ed] border-orange-200" : "bg-white"}`}>
      <div className={`text-2xl font-extrabold ${accent ? "text-[#ff7a45]" : "text-gray-800"}`}>
        {value}
      </div>
      <div className="text-xs text-gray-500 mt-1">{title}</div>
    </div>
  );
}

function TeacherRowCard({
  t,
  expanded,
  onToggle,
  detail,
  detailErr,
}: {
  t: TeacherRow;
  expanded: boolean;
  onToggle: () => void;
  detail: any;
  detailErr?: boolean;
}) {
  return (
    <div className="border rounded-2xl overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 text-left hover:bg-gray-50 transition"
      >
        <div className="min-w-[140px]">
          <div className="font-semibold text-gray-800">{t.name}</div>
          <div className="text-xs text-gray-400">
            @{t.username} · {t.active ? "正常" : "已停用"}
          </div>
        </div>
        <Chip label="班级" value={t.classCount} />
        <Chip label="学生" value={t.studentCount} />
        <Chip label="题目" value={t.questionCount} />
        <div className="text-xs text-gray-500 ml-auto">
          <div>
            最近出题：
            <span className="text-gray-700">{fmtTime(t.lastQuestionAt)}</span>
          </div>
          <div>
            最近作答：
            <span className="text-gray-700">{fmtTime(t.lastActivityAt)}</span>
          </div>
        </div>
        <span
          className={`text-[#3b82f6] text-sm font-semibold ${
            expanded ? "rotate-180" : ""
          } transition-transform`}
        >
          ▾
        </span>
      </button>
      {expanded && (
        <div className="border-t bg-gray-50/50 px-4 py-4 space-y-4">
          {detailErr ? (
            <p className="text-sm text-red-500">加载失败，请稍后再试</p>
          ) : !detail ? (
            <p className="text-sm text-gray-400">加载中…</p>
          ) : (
            <>
              <div>
                <h3 className="text-sm font-bold text-gray-700 mb-2">班级（{detail.classes?.length ?? 0}）</h3>
                <div className="space-y-2">
                  {detail.classes?.map((c: any) => {
                    const tot = c.stats?.reduce((a: number, s: any) => a + (s.totalProblem || 0), 0) || 0;
                    const cor = c.stats?.reduce((a: number, s: any) => a + (s.correct || 0), 0) || 0;
                    const acc = tot ? Math.round((cor / tot) * 100) : 0;
                    return (
                      <div key={c.id} className="border rounded-xl bg-white p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-gray-800">{c.name}</span>
                          <span className="text-xs text-gray-500">
                            班级码 {c.code} · {c.studentCount} 人 · 整体正确率{" "}
                            <b className="text-[#16a34a]">{acc}%</b>
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {c.stats?.length ? (
                            c.stats.map((s: any) => (
                              <span
                                key={s.studentId}
                                className={`rounded-full px-2.5 py-0.5 text-xs ${
                                  s.totalProblem === 0
                                    ? "bg-gray-100 text-gray-400"
                                    : s.accuracy >= 60
                                      ? "bg-green-50 text-green-700"
                                      : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {s.name} · {s.totalProblem}题 / {s.accuracy}%
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-gray-400">暂无学生</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-700 mb-2">题目（{detail.questions?.length ?? 0}）</h3>
                <div className="flex flex-wrap gap-1.5">
                  {detail.questions?.map((q: any) => (
                    <span
                      key={q.id}
                      className="rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 text-xs"
                      title={`${q.knowledge_point || ""} · ${q.language}`}
                    >
                      {q.title} ·{" "}
                      {q.type === "choice" ? "单选" : q.type === "judge" ? "判断" : "编程"}
                    </span>
                  ))}
                  {!detail.questions?.length && (
                    <span className="text-xs text-gray-400">尚未出题</span>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Chip({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-gray-50 px-3 py-1 text-sm">
      <span className="text-gray-400">{label} </span>
      <span className="font-bold text-gray-800">{value}</span>
    </div>
  );
}

function QuestionRows({
  q,
  open,
  onToggle,
}: {
  q: QuestionRow;
  open: boolean;
  onToggle: () => void;
}) {
  const typeText = q.type === "choice" ? "单选" : q.type === "judge" ? "判断" : "编程";
  const diffDots = "★".repeat(Math.max(0, Math.min(5, q.difficulty)));
  return (
    <>
      <tr className="border-b hover:bg-gray-50 cursor-pointer" onClick={onToggle}>
        <td className="px-3 py-3 font-medium text-gray-800">{q.title}</td>
        <td className="px-2 py-3 text-gray-600">{typeText}</td>
        <td className="px-2 py-3 text-amber-500">{diffDots || "—"}</td>
        <td className="px-2 py-3 text-gray-600">{q.language}</td>
        <td className="px-2 py-3 text-gray-600">{q.teacherName}</td>
        <td className="px-2 py-3 text-gray-500">{fmtDate(q.createdAt)}</td>
        <td className="px-3 py-3 text-right">
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
              q.overallAccuracy >= 60
                ? "bg-green-50 text-green-700"
                : q.overallAccuracy > 0
                  ? "bg-amber-50 text-amber-700"
                  : "bg-gray-100 text-gray-400"
            }`}
          >
            {q.submitCount ? `${q.overallAccuracy}%` : "未做"}
          </span>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={7} className="px-4 py-3 bg-gray-50/50">
            {q.classes.length === 0 ? (
              <p className="text-xs text-gray-400">暂无班级作答记录</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {q.classes.map((c) => (
                  <div key={c.classId} className="rounded-xl bg-white border px-3 py-2 text-xs">
                    <div className="font-semibold text-gray-700">{c.className}</div>
                    <div className="text-gray-500">
                      完成率 <b>{c.coverage}%</b>（{c.attempted}/{c.studentCount} 人） · 正确率{" "}
                      <b>{c.accuracy}%</b>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

/* ============================= 教师账号管理 ============================= */
function TeachersTab() {
  const router = useRouter();
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  const [fName, setFName] = useState("");
  const [fUsername, setFUsername] = useState("");
  const [fPassword, setFPassword] = useState("");
  const [formMsg, setFormMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const d = await adminReq("/api/admin/teachers");
      if (d.ok) {
        setTeachers(d.teachers || []);
        setLoaded(true);
      } else if (d.error === "未授权" || d.error === "登录已过期") {
        router.push("/admin/login");
      } else {
        setError(d.error || "加载失败");
      }
    } catch (e: any) {
      setError(e?.message || "加载失败，请稍后再试");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  async function doAuthed(url: string, method: string, body?: any) {
    return api<any>(url, {
      method,
      headers: { "x-admin-token": localStorage.getItem("oj_admin") || "" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  }

  async function create() {
    if (!fName.trim() || !fUsername.trim() || !fPassword) {
      setFormMsg({ type: "err", text: "请填写完整：教师姓名、用户名、密码" });
      return;
    }
    setFormMsg(null);
    try {
      const d = await doAuthed("/api/admin/teachers", "POST", {
        name: fName.trim(),
        username: fUsername.trim(),
        password: fPassword,
      });
      if (d.ok) {
        setFormMsg({ type: "ok", text: `已创建教师「${d.teacher?.name || ""}」，用户名：${fUsername.trim()}` });
        setFName("");
        setFUsername("");
        setFPassword("");
        load();
      } else {
        setFormMsg({ type: "err", text: d.error || "创建失败" });
      }
    } catch (e: any) {
      setFormMsg({ type: "err", text: e?.message || "创建失败" });
    }
  }

  async function resetPwd(t: Teacher) {
    const np = window.prompt(`重置教师「${t.name}」的密码为：`);
    if (!np) return;
    try {
      const d = await doAuthed(`/api/admin/teachers/${t.id}`, "PATCH", { password: np });
      if (d.ok) window.alert("密码已重置");
      else window.alert(d.error || "重置失败");
    } catch (e: any) {
      window.alert(e?.message || "重置失败");
    }
  }

  async function toggleActive(t: Teacher) {
    try {
      const d = await doAuthed(`/api/admin/teachers/${t.id}`, "PATCH", { active: !t.active });
      if (d.ok) load();
      else window.alert(d.error || "操作失败");
    } catch (e: any) {
      window.alert(e?.message || "操作失败");
    }
  }

  async function del(t: Teacher) {
    if (!window.confirm(`确定删除教师「${t.name}」？其名下班级、学生、题目将一并删除，且不可恢复。`)) return;
    try {
      const d = await doAuthed(`/api/admin/teachers/${t.id}`, "DELETE");
      if (d.ok) {
        window.alert("已删除");
        load();
      } else {
        window.alert(d.error || "删除失败");
      }
    } catch (e: any) {
      window.alert(e?.message || "删除失败");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold text-gray-800">教师账号管理</h1>
        <p className="text-sm text-gray-500 mt-1">
          管理员只负责创建和管理教师账号；班级、学生、题目由各教师独立管理。
        </p>
      </div>

      {error && (
        <div onClick={load} className="bg-red-50 text-red-600 rounded-card px-4 py-3 text-sm cursor-pointer">
          🌧️ 网络开小差了，点我重试
        </div>
      )}

      <section className="bg-white rounded-card border shadow-sm p-5">
        <h2 className="font-bold text-gray-800 mb-3">创建教师账号</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            value={fName}
            onChange={(e) => setFName(e.target.value)}
            placeholder="教师姓名"
            className="border rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#3b82f6]"
          />
          <input
            value={fUsername}
            onChange={(e) => setFUsername(e.target.value)}
            placeholder="登录用户名"
            className="border rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#3b82f6]"
          />
          <input
            value={fPassword}
            onChange={(e) => setFPassword(e.target.value)}
            placeholder="初始密码"
            className="border rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#3b82f6]"
          />
        </div>
        {formMsg && (
          <p className={`mt-2 text-sm ${formMsg.type === "ok" ? "text-green-600" : "text-red-600"}`}>
            {formMsg.text}
          </p>
        )}
        <button
          onClick={create}
          className="mt-3 rounded-full px-5 py-2 font-bold text-white bg-[#3b82f6] hover:bg-[#2563eb] transition"
        >
          ＋ 创建教师
        </button>
      </section>

      <section className="bg-white rounded-card border shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b font-bold text-gray-800">教师列表</div>
        {loading ? (
          <div className="p-6 text-center text-gray-400">加载中…</div>
        ) : teachers.length === 0 ? (
          <div className="p-6 text-center text-gray-400">还没有教师，先创建一位吧</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-400 border-b">
                <th className="px-5 py-2">教师</th>
                <th className="px-2 py-2">班级数</th>
                <th className="px-2 py-2">学生数</th>
                <th className="px-2 py-2">状态</th>
                <th className="px-5 py-2 text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {teachers.map((t) => (
                <tr key={t.id} className="border-b last:border-0 hover:bg-gray-50">
                  <td className="px-5 py-3">
                    <div className="font-semibold text-gray-800">{t.name}</div>
                    <div className="text-xs text-gray-400">@{t.username}</div>
                  </td>
                  <td className="px-2 py-3 text-gray-600">{t.classCount}</td>
                  <td className="px-2 py-3 text-gray-600">{t.studentCount}</td>
                  <td className="px-2 py-3">
                    <span
                      className={
                        t.active
                          ? "text-green-600 bg-green-50 rounded-full px-2 py-0.5 text-xs font-medium"
                          : "text-red-500 bg-red-50 rounded-full px-2 py-0.5 text-xs font-medium"
                      }
                    >
                      {t.active ? "正常" : "已停用"}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right space-x-2">
                    <button onClick={() => resetPwd(t)} className="text-blue-600 hover:underline">
                      重置密码
                    </button>
                    <button onClick={() => toggleActive(t)} className="text-amber-600 hover:underline">
                      {t.active ? "停用" : "启用"}
                    </button>
                    <button onClick={() => del(t)} className="text-red-500 hover:underline">
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}