import { NextRequest, NextResponse } from "next/server";
import { S3Storage, FetchClient, Config } from "coze-coding-dev-sdk";
import { authTeacher } from "@/lib/auth";
import { getForwardHeaders } from "@/lib/forward";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

/** 允许的教案/课件格式 */
const ALLOWED: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  md: "text/markdown",
};

const MAX_SIZE = 20 * 1024 * 1024; // 20MB
const MAX_TEXT = 8000; // 注入 prompt 的教案文本上限（字）

/**
 * 上传教案/课件并解析为纯文本，供 AI 出题使用。
 * 流程：接收文件 → 对象存储(uploadFile 得 key) → 签名 URL → FetchClient 解析 → 返回文本。
 */
export async function POST(req: NextRequest) {
  const teacher = await authTeacher(req);
  if (!teacher) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }
  const rl = rateLimit(`llm:upload:${teacher.id}`, 10, 60_000);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: `上传太频繁啦，请 ${rl.retryAfterSec} 秒后再试` }, { status: 429 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "请求格式错误，请选择文件上传" }, { status: 400 });
  }
  const file = form.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ ok: false, error: "未收到文件" }, { status: 400 });
  }
  const f = file as File;
  const origName = f.name || "lesson";
  const ext = origName.includes(".") ? origName.split(".").pop()!.toLowerCase() : "";
  if (!ALLOWED[ext]) {
    return NextResponse.json(
      { ok: false, error: "仅支持 PDF / Word(doc,docx) / PPT(ppt,pptx) / TXT / MD 格式" },
      { status: 400 },
    );
  }
  if (f.size > MAX_SIZE) {
    return NextResponse.json({ ok: false, error: "文件过大，请上传 20MB 以内的文件" }, { status: 400 });
  }

  try {
    const buf = Buffer.from(await f.arrayBuffer());
    // 存储文件名需合法（不含中文/空格），用安全名 + 时间戳，真实 key 由 SDK 返回
    const storage = new S3Storage({
      endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
      accessKey: "",
      secretKey: "",
      bucketName: process.env.COZE_BUCKET_NAME,
      region: "cn-beijing",
    });
    const key = await storage.uploadFile({
      fileContent: buf,
      fileName: `lessons/${Date.now()}_lesson.${ext}`,
      contentType: ALLOWED[ext],
    });
    // 必须用签名 URL 供解析服务访问
    const url = await storage.generatePresignedUrl({ key, expireTime: 3600 });

    const client = new FetchClient(new Config(), getForwardHeaders(req.headers));
    const resp = await client.fetch(url);
    if (resp.status_code !== 0) {
      return NextResponse.json(
        { ok: false, error: `教案解析失败：${resp.status_message || "无法读取该文件内容"}` },
        { status: 422 },
      );
    }
    const text = (resp.content || [])
      .filter((it) => it.type === "text" && it.text)
      .map((it) => it.text as string)
      .join("\n")
      .trim();
    if (!text) {
      return NextResponse.json(
        { ok: false, error: "未能从文件中提取到文字内容（扫描件/纯图片课件暂不支持）" },
        { status: 422 },
      );
    }
    const clipped = text.length > MAX_TEXT ? text.slice(0, MAX_TEXT) : text;
    return NextResponse.json({
      ok: true,
      fileName: origName,
      title: resp.title || origName,
      text: clipped,
      chars: clipped.length,
      truncated: text.length > MAX_TEXT,
    });
  } catch (e) {
    console.error("[lesson-upload] 解析失败 name=%s", origName);
    console.error((e as Error)?.stack || String(e));
    return NextResponse.json(
      { ok: false, error: "教案上传或解析失败，请稍后再试" },
      { status: 500 },
    );
  }
}
