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
  if (!kp) {
    return NextResponse.json({ ok: false, error: "知识点不能为空" }, { status: 400 });
  }

  // 鉴权头透传给平台 SDK（LLM 调用需要）
  const headers = getForwardHeaders(req.headers);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };
      try {
        const result = await generateQuestions(
          {
            knowledgePoint: kp,
            difficulty,
            language,
            headers,
            teacherId: teacher.id,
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
        controller.close();
      }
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
