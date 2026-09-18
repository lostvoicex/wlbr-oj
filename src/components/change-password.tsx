"use client";

import { useState } from "react";
import { api } from "@/lib/client";

/**
 * 通用的「修改密码」弹窗。
 * @param open 是否打开
 * @param onClose 关闭回调
 * @param endpoint 改密码接口（如 /api/teacher/password、/api/admin/password）
 * @param tokenHeader 鉴权头（x-teacher-token / x-admin-token）
 * @param tokenCacheKey localStorage 里存 token 的字段
 * @param accent 主色
 */
export function ChangePasswordDialog({
  open,
  onClose,
  endpoint,
  tokenHeader,
  tokenCacheKey,
  accent = "#3b82f6",
}: {
  open: boolean;
  onClose: () => void;
  endpoint: string;
  tokenHeader: string;
  tokenCacheKey: string;
  accent?: string;
}) {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const submit = async () => {
    setMsg(null);
    if (newPassword.length < 6) {
      setMsg({ type: "err", text: "新密码至少 6 位" });
      return;
    }
    if (newPassword !== confirm) {
      setMsg({ type: "err", text: "两次输入的新密码不一致" });
      return;
    }
    setBusy(true);
    try {
      const raw = localStorage.getItem(tokenCacheKey) || "";
      let token = raw;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && parsed.token) token = parsed.token;
      } catch {
        /* 纯 token 字符串 */
      }
      const r = await api<{ ok: boolean; message?: string; error?: string }>(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", [tokenHeader]: token },
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      if (r.ok) {
        setMsg({ type: "ok", text: r.message || "密码修改成功" });
        setOldPassword("");
        setNewPassword("");
        setConfirm("");
      } else {
        setMsg({ type: "err", text: r.error || "修改失败" });
      }
    } catch (e) {
      setMsg({ type: "err", text: (e as Error)?.message || "网络开小差啦，请稍后重试" });
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-100";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-black text-slate-800">修改密码</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600" aria-label="关闭">
            ✕
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-600">原密码</label>
            <input
              type="password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              placeholder="请输入当前密码"
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-600">新密码</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="至少 6 位"
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-600">确认新密码</label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="再输入一次新密码"
              className={inputCls}
            />
          </div>
          {msg && (
            <p
              className={`rounded-xl px-3 py-2 text-sm font-medium ${
                msg.type === "ok"
                  ? "bg-green-50 text-green-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              {msg.text}
            </p>
          )}
          <button
            onClick={submit}
            disabled={busy}
            className="w-full rounded-full py-2.5 text-sm font-bold text-white transition disabled:opacity-60"
            style={{ backgroundColor: accent }}
          >
            {busy ? "提交中…" : "保存新密码"}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 「修改密码」按钮（打开弹窗用），供 header 顶部直接挂载。
 */
export function ChangePasswordButton({
  endpoint,
  tokenHeader,
  tokenCacheKey,
  label = "修改密码",
  accent = "#3b82f6",
  className = "",
}: {
  endpoint: string;
  tokenHeader: string;
  tokenCacheKey: string;
  label?: string;
  accent?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={
          className ||
          "shrink-0 whitespace-nowrap rounded-full bg-white/10 px-4 py-1.5 text-sm hover:bg-white/20"
        }
      >
        🔑 {label}
      </button>
      <ChangePasswordDialog
        open={open}
        onClose={() => setOpen(false)}
        endpoint={endpoint}
        tokenHeader={tokenHeader}
        tokenCacheKey={tokenCacheKey}
        accent={accent}
      />
    </>
  );
}