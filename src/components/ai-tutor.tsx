"use client";

import React, { useState, useRef, useEffect } from "react";
import { api } from "@/lib/client";

const LEVEL_LABEL = ["拆题", "思路方向", "伪代码", "代码骨架"];
const LEVEL_DESC = [
  "先一起看懂题目",
  "找找思路方向",
  "理清步骤框架",
  "补全关键代码",
];

export function AiTutor({
  studentId,
  questionId,
  judgeResult,
  judgeDetail,
}: {
  studentId: number;
  questionId: number;
  judgeResult?: string;
  judgeDetail?: string;
}) {
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState(0);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState<{ role: "u" | "a"; text: string }[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (open && boxRef.current) {
      boxRef.current.scrollTop = boxRef.current.scrollHeight;
    }
  }, [msgs, open]);

  async function openPanel() {
    setOpen(true);
    if (!startedRef.current) {
      try {
        const r = await api<{ level?: number }>(
          `/api/tutor/state?studentId=${studentId}&questionId=${questionId}`,
        );
        setLevel(r.level ?? 0);
        startedRef.current = true;
      } catch {
        /* ignore */
      }
    }
  }

  async function send() {
    const text = input.trim();
    if (!text || loading) return;
    setMsgs((m) => [...m, { role: "u", text }]);
    setInput("");
    setLoading(true);
    try {
      const d = await api<{
        ok?: boolean;
        reply?: string;
        level?: number;
        done?: boolean;
      }>("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          questionId,
          message: text,
          judgeResult,
          judgeDetail,
        }),
      });
      if (typeof d.level === "number") setLevel(d.level);
      if (d.done) setDone(true);
      setMsgs((m) => [
        ...m,
        { role: "a", text: d.reply || "（暂时没想好怎么回答）" },
      ]);
    } catch (e: unknown) {
      const msg =
        e instanceof Error ? e.message : "哎呀，助教开小差了，再试一次吧～";
      setMsgs((m) => [...m, { role: "a", text: msg }]);
    } finally {
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={openPanel}
        className="fixed bottom-6 right-6 z-40 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-orange-400 to-rose-500 text-3xl shadow-xl transition hover:scale-110"
        aria-label="AI 助教"
      >
        💡
      </button>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 z-40 flex h-[26rem] w-[21rem] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
      <div className="flex items-center justify-between bg-gradient-to-r from-orange-400 to-rose-500 px-4 py-3 text-white">
        <div>
          <p className="text-sm font-black">AI 助教 💡</p>
          <p className="text-xs text-white/85">
            第 {level + 1} 阶段 · {LEVEL_LABEL[level]}{" "}
            {done && <span className="font-bold">· 已通关 🎉</span>}
          </p>
        </div>
        <button
          onClick={() => setOpen(false)}
          className="rounded-full bg-white/20 px-2 text-sm hover:bg-white/30"
        >
          ✕
        </button>
      </div>

      <div className="px-3 pt-2 text-[11px] text-slate-400">
        {LEVEL_DESC[Math.min(level, 3)]} · 先说说你的想法，助教才能更好地帮你
      </div>

      <div
        ref={boxRef}
        className="flex-1 space-y-2 overflow-y-auto bg-slate-50 px-3 py-3"
      >
        {msgs.map((m, i) => (
          <div
            key={i}
            className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-relaxed ${
              m.role === "u"
                ? "ml-auto bg-indigo-500 text-white"
                : "bg-white text-slate-700 shadow-sm"
            }`}
          >
            {m.text}
          </div>
        ))}
        {msgs.length === 0 && (
          <p className="pt-6 text-center text-sm text-slate-400">
            🙋 在这里输入你的想法或问题，我会一步步帮你～
          </p>
        )}
        {loading && (
          <div className="bg-white px-3 py-2 text-sm text-slate-400 shadow-sm">
            助教正在思考……
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-slate-100 p-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="说说你怎么想的…"
          className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-orange-400"
        />
        <button
          onClick={send}
          disabled={loading}
          className="rounded-xl bg-gradient-to-r from-orange-400 to-rose-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          发送
        </button>
      </div>
    </div>
  );
}