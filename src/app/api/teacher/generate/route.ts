import { NextRequest, NextResponse } from "next/server";
import { authTeacher } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { generateQuestions } from "@/lib/generator";
import { LlmError } from "@/lib/llm";
import { getForwardHeaders } from "@/lib/forward";

/** 生成与自动验证入库（SSE 流式实时日志：逐题校验/沙箱实跑/打回重生） */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 180;

export async function POST(req: NextRequest) {
  const teacher = await authTeacher(req);
  if (!teacher) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }

  let body: {
    knowledgePoint?: string;
    difficulty?: number;
    language?: "cpp" | "python" | "both";
    type?: "choice" | "judge" | "program" | "all";
    examSys?: string;
    examLevel?: number;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 });
  }

  const kp = (body.knowledgePoint || "").trim();
  const difficulty = Math.min(5, Math.max(1, Number(body.difficulty) || 1));
  const language = (body.language as "cpp" | "python" | "both") || "cpp";
  const type = (body.type as "choice" | "judge" | "program" | "all") || "all";
  const examSys = (body.examSys || "none") as string;
  const examLevel = Number(body.examLevel) || undefined;
  if (!kp) {
    return NextResponse.json({ ok: false, error: "知识点不能为空" }, { status: 400 });
  }

  // 鉴权头透传给平台 SDK（LLM 调用需要）
  const headers = getForwardHeaders(req.headers);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (event: string, data: unknown) => {
        if (closed) return; // 客户端已断开，不再写入
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
          );
        } catch {
          closed = true; // controller 已关闭/出错，静默丢弃后续事件
        }
      };
      try {
        const result = await generateQuestions(
          {
            knowledgePoint: kp,
            difficulty,
            language,
            headers,
            teacherId: teacher.id,
            examSys,
            examLevel,
            onProgress: (log) => send("log", log),
          },
          type,
        );
        send("done", {
          ok: true,
          inserted: result.inserted,
          failures: result.failures,
          insertedCount: result.inserted.length,
          failureCount: result.failures.length,
        });
      } catch (e) {
        console.error("[generate] 出题失败:", e);
        if (e instanceof LlmError) {
          send("error", {
            ok: false,
            llmError: true,
            billingIssue: e.kind === "billing",
            error: e.message,
          });
        } else {
          send("error", { ok: false, error: "AI 出题失败，请稍后重试或降低批量" });
        }
      } finally {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            /* 已关闭则忽略 */
          }
        }
      }
    },
    cancel() {
      /* 客户端主动断开：标记即可，start 内 send 会因 closed 静默停止 */
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
