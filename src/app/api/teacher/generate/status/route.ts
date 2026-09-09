import { NextRequest, NextResponse } from "next/server";
import { authTeacher } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { inFlightJobId } from "@/lib/generation-runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * 出题任务状态/日志轮询接口。
 * - 无 jobId：返回该教师最近一次任务 + 在途标记；
 * - 有 jobId：返回该任务最新进度（含完整日志、成功/失败清单）。
 * running 时前端据此自动续接日志；done/failed 展示最终结果。
 */
export async function GET(req: NextRequest) {
  const teacher = await authTeacher(req);
  if (!teacher) {
    return NextResponse.json({ ok: false, error: "未授权" }, { status: 401 });
  }

  const store = getStore();
  const jobIdRaw = new URL(req.url).searchParams.get("jobId");
  const jobId = jobIdRaw ? Number(jobIdRaw) : undefined;

  let job: any = null;
  if (jobId && Number.isFinite(jobId)) {
    job = await store.getGenerationJob(jobId, teacher.id);
  } else {
    job = await store.latestGenerationJob(teacher.id);
  }

  const runningInFlight = inFlightJobId(teacher.id);

  if (!job) {
    return NextResponse.json({ ok: true, job: null, running: false });
  }

  // 内存中确有在途任务，但 DB 标记为 failed（服务重启恢复）时以在途为准
  const running = job.status === "running" || runningInFlight === job.id;

  return NextResponse.json({
    ok: true,
    job,
    running,
  });
}