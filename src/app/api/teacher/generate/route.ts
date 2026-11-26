import { NextRequest, NextResponse } from "next/server";
import { authTeacher } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { inFlightJobId, startGenerationJob } from "@/lib/generation-runner";
import { getForwardHeaders } from "@/lib/forward";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 180;

/** 发起 AI 出题任务（后台异步执行）。立即返回 jobId，不阻塞页面。 */
export async function POST(req: NextRequest) {
  const teacher = await authTeacher(req);
  if (!teacher) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }
  const rl = rateLimit(`llm:generate:${teacher.id}`, 5, 60_000);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: `出题太频繁啦，请 ${rl.retryAfterSec} 秒后再试（AI 出题较耗资源）` }, { status: 429 });
  }

  let body: {
    knowledgePoint?: string;
    difficulty?: number;
    language?: "cpp" | "python" | "both";
    type?: "choice" | "multi" | "judge" | "program" | "all";
    examSys?: string;
    examLevel?: number;
    batchCounts?: Partial<Record<"choice" | "multi" | "judge" | "program", number>>;
    lessonText?: string;
    description?: string;
    style?: "story" | "luogu";
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 });
  }

  const lessonText = (body.lessonText || "").trim();
  const description = (body.description || "").trim();
  // 知识点：教案模式下可缺省（AI 依据教案出题），否则必填
  const kp = (body.knowledgePoint || "").trim() || (lessonText ? "当堂练习" : "");
  const difficulty = Math.min(5, Math.max(1, Number(body.difficulty) || 1));
  const language = (body.language as "cpp" | "python" | "both") || "cpp";
  const requestedType = body.type || "all";
  if (!["choice", "multi", "judge", "program", "all"].includes(requestedType)) {
    return NextResponse.json({ ok: false, error: "不支持的题型" }, { status: 400 });
  }
  const type = requestedType as "choice" | "multi" | "judge" | "program" | "all";
  const style = (body.style === "luogu" ? "luogu" : "story") as "story" | "luogu";
  const examSys = (body.examSys || "none") as string;
  const examLevel = Number(body.examLevel) || undefined;
  const defaults = { choice: 15, multi: 10, judge: 10, program: 2 };
  const batchCounts = { choice: 0, multi: 0, judge: 0, program: 0 };
  const selectedTypes = type === "all" ? (Object.keys(defaults) as Array<keyof typeof defaults>) : [type];
  for (const key of selectedTypes) {
    const raw = body.batchCounts?.[key];
    const value = raw === undefined ? defaults[key] : Number(raw);
    const max = key === "program" ? 10 : 20;
    if (!Number.isInteger(value) || value < 0 || value > max || (type !== "all" && value < 1)) {
      return NextResponse.json({ ok: false, error: `${key} 题量须为 ${type === "all" ? 0 : 1}-${max} 的整数` }, { status: 400 });
    }
    batchCounts[key] = value;
  }
  const totalRequested = Object.values(batchCounts).reduce((sum, count) => sum + count, 0);
  if (totalRequested < 1 || totalRequested > 40) {
    return NextResponse.json({ ok: false, error: "本次总题量须为 1-40 道" }, { status: 400 });
  }
  if (!kp) {
    return NextResponse.json({ ok: false, error: "知识点不能为空（或上传教案/课件）" }, { status: 400 });
  }

  // 同一教师已有在途任务，直接返回在途 jobId（页面可续接日志）
  const running = inFlightJobId(teacher.id);
  if (running != null) {
    return NextResponse.json({ ok: true, jobId: running, alreadyRunning: true });
  }

  const headers = getForwardHeaders(req.headers);
  const jobId = await startGenerationJob(teacher.id, {
    knowledgePoint: kp,
    difficulty,
    language,
    type,
    examSys,
    examLevel,
    batchCounts,
    lessonText: lessonText || undefined,
    description: description || undefined,
    style,
    headers,
  });
  return NextResponse.json({ ok: true, jobId, alreadyRunning: false });
}

/** 查询出题任务状态（轮询续接）。支持 ?jobId= 指定，缺省返回最新任务。 */
export async function GET(req: NextRequest) {
  const teacher = await authTeacher(req);
  if (!teacher) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }
  const sp = req.nextUrl.searchParams;
  const store = getStore();
  // 服务重启恢复：把启动前遗留的 running 任务标记为 failed
  const jobId = Number(sp.get("jobId") || "0");
  const job = jobId
    ? await store.getGenerationJob(jobId, teacher.id)
    : await store.latestGenerationJob(teacher.id);
  if (!job) {
    return NextResponse.json({ ok: true, job: null, inFlight: false });
  }
  return NextResponse.json({
    ok: true,
    job: {
      id: job.id,
      status: job.status,
      log: job.log,
      inserted: job.inserted,
      failures: job.failures,
      insertedCount: job.insertedCount,
      failureCount: job.failureCount,
      error: job.error,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      finishedAt: job.finishedAt,
    },
    inFlight: job.status === "running",
  });
}