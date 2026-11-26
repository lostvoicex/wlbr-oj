"use client";

import { useState } from "react";
import { api } from "@/lib/client";

/**
 * 通用的「修改用户名」弹窗。
 * 修改前要求输入当前密码，成功后保留当前登录状态，并同步本地账号缓存。
 */
export function ChangeUsernameDialog({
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
  const [newUsername, setNewUsername] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const close = () => {
    if (busy) return;
    setNewUsername("");
    setPassword("");
    setMsg(null);
    onClose();
  };

  const submit = async () => {
    const username = newUsername.trim();
    setMsg(null);
    if (username.length < 2 || username.length > 20 || /\s/.test(username)) {
      setMsg({ type: "err", text: "用户名需为 2-20 个字符，且不能包含空格" });
      return;
    }
    if (!password) {
      setMsg({ type: "err", text: "请输入当前密码以确认身份" });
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

      const r = await api<{ ok: boolean; username?: string; message?: string; error?: string }>(
        endpoint,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", [tokenHeader]: token },
          body: JSON.stringify({ newUsername: username, password }),
        },
      );

      if (r.ok) {
        const savedUsername = r.username || username;
        setMsg({ type: "ok", text: r.message || "用户名修改成功" });
        setNewUsername(savedUsername);
        setPassword("");
        // 教师端缓存中包含 teacher.username；同步更新，避免刷新后仍显示旧用户名。
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            if (parsed.teacher && typeof parsed.teacher === "object") {
              parsed.teacher.username = savedUsername;
            } else if ("username" in parsed) {
              parsed.username = savedUsername;
            }
            localStorage.setItem(tokenCacheKey, JSON.stringify(parsed));
          }
        } catch {
          /* 管理员端只保存 token，无需更新缓存 */
        }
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={close}>
      <div
        className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-black text-slate-800">修改用户名</h3>
          <button onClick={close} className="text-slate-400 hover:text-slate-600" aria-label="关闭">
            ✕
          </button>
        </div>
        <p className="mb-4 text-xs leading-5 text-slate-500">
          修改后当前登录状态会保留，下次登录请使用新用户名。
        </p>
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-600">新用户名</label>
            <input
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="2-20 个字符，不含空格"
              autoComplete="username"
              maxLength={20}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-600">当前密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="输入当前密码以确认身份"
              autoComplete="current-password"
              onKeyDown={(e) => e.key === "Enter" && !busy && submit()}
              className={inputCls}
            />
          </div>
          {msg && (
            <p
              className={`rounded-xl px-3 py-2 text-sm font-medium ${
                msg.type === "ok" ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"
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
            {busy ? "提交中…" : "保存新用户名"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 「修改用户名」按钮，供管理员和教师工作台顶部直接挂载。 */
export function ChangeUsernameButton({
  endpoint,
  tokenHeader,
  tokenCacheKey,
  label = "修改用户名",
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
        👤 {label}
      </button>
      <ChangeUsernameDialog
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
