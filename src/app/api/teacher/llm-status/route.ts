import { NextRequest, NextResponse } from "next/server";
import { currentModel, isLLMConfigured } from "@/lib/llm";
import { requireTeacher } from "../classes/route";

export async function GET(request: NextRequest) {
  if (!requireTeacher(request))
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  const env = !!(process.env.LLM_API_KEY || process.env.LLM_BASE_URL);
  const configured = isLLMConfigured();
  return NextResponse.json({
    ok: true,
    configured,
    mode: env ? "openai-compat" : "platform",
    model: process.env.LLM_MODEL || currentModel(),
    haveEnv: env,
  });
}