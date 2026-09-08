import { NextRequest, NextResponse } from "next/server";
import { generateQuestions } from "@/lib/generator";
import { getForwardHeaders } from "@/lib/forward";
import { LlmError } from "@/lib/llm";
import { requireTeacher } from "../classes/route";

export async function POST(request: NextRequest) {
  const au = await requireTeacher(request);
  if (!au)
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const body = await request.json();
  const knowledgePoint = body.knowledgePoint || "综合";
  const difficulty = Math.max(1, Math.min(5, Number(body.difficulty) || 1));
  const language = body.language === "cpp" || body.language === "python" ? body.language : "both";
  const type = body.type === "program" || body.type === "judge" ? body.type : body.type === "choice" ? "choice" : "all";
  const headers = getForwardHeaders(request.headers);

  try {
    const result = await generateQuestions(
      { knowledgePoint, difficulty, language, headers, teacherId: au.id },
      type,
    );
    return NextResponse.json({
      ok: true,
      inserted: result.inserted,
      failures: result.failures,
      insertedCount: result.inserted.length,
      failureCount: result.failures.length,
    });
  } catch (e) {
    if (e instanceof LlmError) {
      if (e.kind === "billing") {
        return NextResponse.json({
          ok: false,
          code: "LLM_BILLING",
          error: "AI 助手当前不可用（欠费或额度已用完），请充值或检查 LLM 配置后再出题。",
        });
      }
      if (e.kind === "unavailable") {
        return NextResponse.json({
          ok: false,
          code: "LLM_UNAVAILABLE",
          error: "AI 助手未配置或暂时连不上，请检查 LLM_BASE_URL / LLM_API_KEY 或平台 AI 配置。",
        });
      }
    }
    return NextResponse.json({
      ok: false,
      error: (e as Error).message.slice(0, 500),
    });
  }
}

export const runtime = "nodejs";
export const maxDuration = 300;