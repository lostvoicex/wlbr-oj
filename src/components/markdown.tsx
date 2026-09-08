"use client";

import React from "react";

/**
 * 轻量 Markdown 渲染器（面向少儿编程题面）。
 * 支持：标题、段落、加粗、行内代码、代码块、无序列举、分割线。
 */
function renderInline(text: string, keyBase: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // 拆分行内代码
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  parts.forEach((p, i) => {
    if (p.startsWith("`") && p.endsWith("`")) {
      nodes.push(
        <code
          key={`${keyBase}-c${i}`}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.9em] text-rose-600"
        >
          {p.slice(1, -1)}
        </code>,
      );
    } else if (p.startsWith("**") && p.endsWith("**")) {
      nodes.push(
        <strong key={`${keyBase}-b${i}`} className="font-bold text-slate-800">
          {p.slice(2, -2)}
        </strong>,
      );
    } else if (p) {
      nodes.push(<React.Fragment key={`${keyBase}-t${i}`}>{p}</React.Fragment>);
    }
  });
  return nodes;
}

export function Markdown({ source }: { source: string }) {
  const lines = source.split(/\r?\n/);
  const out: React.ReactNode[] = [];
  let i = 0;
  let inCode = false;
  let codeBuf: string[] = [];
  let listBuf: string[] = [];
  let key = 0;

  const flushList = () => {
    if (listBuf.length) {
      out.push(
        <ul key={`ul-${key++}`} className="my-2 space-y-1 pl-5">
          {listBuf.map((li, idx) => (
            <li key={idx} className="list-disc text-slate-700">
              {renderInline(li, `li-${idx}`)}
            </li>
          ))}
        </ul>,
      );
      listBuf = [];
    }
  };

  for (; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith("```")) {
      if (inCode) {
        out.push(
          <pre
            key={`pre-${key++}`}
            className="my-2 overflow-x-auto rounded-lg bg-slate-900 p-3 text-sm text-emerald-300"
          >
            {codeBuf.join("\n")}
          </pre>,
        );
        codeBuf = [];
        inCode = false;
      } else {
        flushList();
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    const t = line.trim();
    if (!t) {
      flushList();
      continue;
    }
    if (/^#{1,4}\s/.test(t)) {
      flushList();
      const level = t.match(/^(#{1,4})/)?.[1].length ?? 2;
      const content = t.replace(/^#{1,4}\s*/, "");
      const size =
        level === 1
          ? "text-xl font-black"
          : level === 2
            ? "text-lg font-bold"
            : level === 3
              ? "text-base font-bold"
              : "text-sm font-semibold";
      out.push(
        <p key={`h-${key++}`} className={`${size} mb-1 mt-2 text-slate-900`}>
          {renderInline(content, `h${level}-${i}`)}
        </p>,
      );
    } else if (/^[-*•]\s/.test(t)) {
      listBuf.push(t.replace(/^[-*•]\s*/, ""));
    } else if (/^---+$/.test(t)) {
      flushList();
      out.push(<hr key={`hr-${key++}`} className="my-3 border-slate-200" />);
    } else {
      flushList();
      out.push(
        <p key={`p-${key++}`} className="my-1.5 leading-relaxed text-slate-700">
          {renderInline(t, `p-${i}`)}
        </p>,
      );
    }
  }
  flushList();
  if (inCode && codeBuf.length) {
    out.push(<pre key={`pre-${key++}`}>{codeBuf.join("\n")}</pre>);
  }
  return <div className="text-[15px]">{out}</div>;
}