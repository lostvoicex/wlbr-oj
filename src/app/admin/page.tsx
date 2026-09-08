"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
import { api } from "@/lib/client";

type Teacher = {
  id: number;
  username: string;
  name: string;
  active: boolean;
  classCount: number;
  studentCount: number;
};

export default function AdminPage() {
  const router = useRouter();
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  // 新建教师表单
  const [fName, setFName] = useState("");
  const [fUsername, setFUsername] = useState("");
  const [fPassword, setFPassword] = useState("");
  const [formMsg, setFormMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const token = () => localStorage.getItem("oj_admin") || "";

  const load = useCallback(async () => {
    setError("");
    const t = token();
    if (!t) {
      router.push("/admin/login");
      return;
    }
    try {
      const d = await api("/api/admin/teachers", { headers: { "x-admin-token": t } });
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
      headers: { "x-admin-token": token() },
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
        setFormMsg({ type: "ok", text: `已创建教师「${d.teacher?.name}」，用户名：${d.teacher?.username}` });
        setFName(""); setFUsername(""); setFPassword("");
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
      const d = await doAuthed(`/api/admin/teachers/${t.id}`, "PATCH", { action: "reset", password: np });
      if (d.ok) window.alert("密码已重置");
      else window.alert(d.error || "重置失败");
    } catch (e: any) {
      window.alert(e?.message || "重置失败");
    }
  }

  async function toggleActive(t: Teacher) {
    try {
      const d = await doAuthed(`/api/admin/teachers/${t.id}`, "PATCH", {
        action: "active",
        active: !t.active,
      });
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

  function logout() {
    localStorage.removeItem("oj_admin");
    router.push("/admin/login");
  }

  return (
    <div className="min-h-screen bg-[#faf7f2]">
      <header className="bg-white border-b sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BrandLogo size={34} />
            <span className="font-bold text-gray-800">{BRAND_NAME} · 管理员</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <button onClick={logout} className="text-gray-500 hover:text-gray-700">
              退出登录
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        <h1 className="text-xl font-extrabold text-gray-800">教师账号管理</h1>
        <p className="text-sm text-gray-500 -mt-4">
          管理员只负责创建和管理教师账号；班级、学生、题目由各教师独立管理。
        </p>

        {error && (
          <div className="bg-red-50 text-red-600 rounded-card px-4 py-3 text-sm">
            🌧️ 网络开小差了，点我重试
          </div>
        )}

        {/* 新建教师 */}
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

        {/* 教师列表 */}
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
      </main>
    </div>
  );
}