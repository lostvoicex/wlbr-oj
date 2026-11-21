import { NextRequest, NextResponse } from "next/server";
import { authTeacher } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";
import JSZip from "jszip";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * 教案/课件上传解析（完全自托管，不依赖任何平台 SDK 或对象存储）。
 * 上传文件直接在服务端内存中解析为纯文本：
 *  - pdf        → pdf-parse
 *  - docx       → mammoth
 *  - pptx       → jszip 解包读取幻灯片文本
 *  - txt / md   → 直接读取
 * 老二进制 .doc / .ppt 请先「另存为」docx / pptx 或 PDF。
 */

const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20MB
const MAX_TEXT_CHARS = 8000; // 解析文本截断上限，避免 prompt 过长
const ALLOWED_EXT = ["pdf", "docx", "pptx", "txt", "md", "doc", "ppt"];

function extOf(name: string): string {
  return (name.split(".").pop() || "").toLowerCase();
}

/** pptx：解包按页提取 <a:t> 文本。 */
async function extractPptx(buf: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buf);
  const names = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => {
      const ai = parseInt(a.match(/slide(\d+)/)?.[1] || "0", 10);
      const bi = parseInt(b.match(/slide(\d+)/)?.[1] || "0", 10);
      return ai - bi;
    });
  const parts: string[] = [];
  for (const n of names) {
    const xml = await zip.file(n)!.async("text");
    const texts = Array.from(xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)).map((m) => m[1]);
    if (texts.length) parts.push(texts.join(" "));
  }
  return parts.join("\n");
}

async function extractText(fileName: string, buf: Buffer): Promise<string> {
  const ext = extOf(fileName);
  if (ext === "txt" || ext === "md") return buf.toString("utf-8");
  if (ext === "pdf") {
    const parser = new PDFParse({ data: buf });
    try {
      const r = await parser.getText();
      return r.text || "";
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  }
  if (ext === "docx") {
    const r = await mammoth.extractRawText({ buffer: buf });
    return r.value || "";
  }
  if (ext === "pptx") return extractPptx(buf);
  throw new Error("不支持的文件格式");
}

export async function POST(request: NextRequest) {
  const teacher = await authTeacher(request);
  if (!teacher) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }
  const limited = rateLimit(`llm:upload:${teacher.id || "t"}`, 10, 60_000);
  if (!limited.ok) {
    return NextResponse.json(
      { ok: false, error: `操作过于频繁，请 ${limited.retryAfterSec}s 后再试` },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: "未接收到文件" }, { status: 400 });
    }
    const ext = extOf(file.name);
    if (!ALLOWED_EXT.includes(ext)) {
      return NextResponse.json(
        { ok: false, error: "仅支持 pdf / docx / pptx / txt / md 格式" },
        { status: 400 },
      );
    }
    if (ext === "doc" || ext === "ppt") {
      return NextResponse.json(
        { ok: false, error: `暂支持新版格式：请在 Office/WPS 中把 .${ext}「另存为」.${ext}x 或 PDF 后重新上传` },
        { status: 422 },
      );
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ ok: false, error: "文件过大，请上传 20MB 以内的文档" }, { status: 413 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    let text = await extractText(file.name, buf);
    // 规范化空白
    text = text.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

    if (!text) {
      return NextResponse.json(
        { ok: false, error: "未能解析出文字内容：若是扫描件或纯图片文档，请提供可复制文字的版本" },
        { status: 422 },
      );
    }
    const truncated = text.length > MAX_TEXT_CHARS;
    if (truncated) text = text.slice(0, MAX_TEXT_CHARS);

    return NextResponse.json({
      ok: true,
      fileName: file.name,
      text,
      chars: text.length,
      truncated,
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "文档解析失败，请重试" },
      { status: 500 },
    );
  }
}
