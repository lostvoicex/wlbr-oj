import { NextRequest, NextResponse } from "next/server";
import { generateQuestions } from "@/lib/generator";
import { getForwardHeaders } from "@/lib/forward";
import { requireTeacher } from "../classes/route";

export async function POST(request: NextRequest) {
  if (!(await requireTeacher(request)))
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const body = await request.json();
  const knowledgePoint = body.knowledgePoint || "综合";
  const difficulty = Math.max(1, Math.min(5, Number(body.difficulty) || 1));
  const language = body.language === "cpp" || body.language === "python" ? body.language : "both";
  const type = body.type === "program" || body.type === "judge" ? body.type : body.type === "choice" ? "choice" : "all";
  const headers = getForwardHeaders(request.headers);

  try {
    const result = await generateQuestions(
      { knowledgePoint, difficulty, language, headers },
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
    return NextResponse.json({
      ok: false,
      error: (e as Error).message.slice(0, 500),
    });
  }
}

export const runtime = "nodejs";
export const maxDuration = 300;