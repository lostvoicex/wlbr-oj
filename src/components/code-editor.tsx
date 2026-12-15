"use client";

import React, { useRef, useEffect } from "react";

const PY_KEYWORDS =
  "def if elif else for while return import from print input and or not in True False None class try except break continue range len int float str list that".split(" ");
const CPP_KEYWORDS =
  "include using namespace std int float double char bool long string vector for while if else return main void break continue cin cout endl iostream algorithm".split(
    " ",
  );

function tokenize(code: string, lang: string) {
  const tokens: { t: string; cls: string }[] = [];
  const re =
    /(\/\/[^\n]*|#[^\n]*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(\b\d+\.?\d*\b)|([A-Za-z_]\w*)|(\s+)|(.)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    const [all, comment, str, num, word, space, other] = m;
    if (comment) tokens.push({ t: all, cls: "text-slate-500 italic" });
    else if (str) tokens.push({ t: all, cls: "text-amber-300" });
    else if (num) tokens.push({ t: all, cls: "text-fuchsia-400" });
    else if (word) {
      const kw = (lang === "python" ? PY_KEYWORDS : CPP_KEYWORDS).includes(
        word,
      );
      const cls = kw
        ? "text-sky-400 font-semibold"
        : lang === "python" && ["print", "input", "range", "len", "int", "float", "str", "list"].includes(word)
          ? "text-emerald-400"
          : "text-slate-100";
      tokens.push({ t: word, cls });
    } else if (space) tokens.push({ t: space, cls: "" });
    else tokens.push({ t: all, cls: "text-slate-200" });
  }
  return tokens;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function CodeEditor({
  value,
  onChange,
  language,
}: {
  value: string;
  onChange: (v: string) => void;
  language: string;
}) {
  const preRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const pre = preRef.current;
    if (!pre) return;
    let html = "";
    for (const tk of tokenize(value, language)) {
      html += `<span class="${tk.cls}">${esc(tk.t)}</span>`;
    }
    pre.innerHTML = html + "\n";
  }, [value, language]);

  const syncScroll = () => {
    if (preRef.current && taRef.current) {
      preRef.current.scrollTop = taRef.current.scrollTop;
      preRef.current.scrollLeft = taRef.current.scrollLeft;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const newVal = value.substring(0, start) + "    " + value.substring(end);
      onChange(newVal);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 4;
      });
    }
  };

  return (
    <div className="relative h-full min-h-[240px] w-full overflow-hidden rounded-xl bg-slate-950">
      <div
        ref={preRef}
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words bg-slate-950 p-4 font-mono text-[14px] leading-6 text-transparent"
      />
      <textarea
        ref={taRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onScroll={syncScroll}
        onKeyDown={handleKeyDown}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className="relative z-10 h-full w-full resize-none whitespace-pre-wrap break-words overflow-auto bg-transparent p-4 font-mono text-[14px] leading-6 text-slate-100 caret-sky-400 outline-none"
        placeholder="在这里写代码……"
      />
    </div>
  );
}