import { getStore } from "@/lib/db";
import { generateQuestions } from "@/lib/generator";
import { LlmError } from "@/lib/llm";

/**
 * AI 出题后台异步执行器。
 * 出题任务在服务端独立线程/Promise 中运行，与前端 SSE 连接解耦：
 * 前端刷新/切走/断开连接都不会中止任务。进度/日志/结果写入 generation_jobs 表，
 * 前端通过 GET /api/teacher/generate/status?jobId= 轮询续接。
 */
export type GenJobParams = {
  knowledgePoint: string;
  difficulty: number;
  language: "cpp" | "python" | "both";
  type: "choice" | "multi" | "judge" | "program" | "all";
  examSys?: string;
  examLevel?: number;
  batchCounts?: { choice?: number; multi?: number; judge?: number; program?: number };
  lessonText?: string;
  description?: string;
  style?: "story" | "luogu";
  headers: Record<string, string>;
};

// 运行中的任务集合：防止 Promise 被 GC 中断，也便于并发去重
type JobPromise = Promise<void> & { _tid?: number };
const inFlight = new Map<number, JobPromise>();

/** 获取某教师在途（running）任务的 jobId，无则在途任务返回 null。 */
export function inFlightJobId(teacherId: number): number | null {
  for (const [jobId, p] of inFlight) {
    if (p._tid === teacherId) return jobId;
  }
  return null;
}

/** 异步启动出题任务（不 await），立即返回 jobId。 */
export async function startGenerationJob(
  teacherId: number,
  params: GenJobParams,
): Promise<number> {
  // 同一教师已有在途任务则直接返回其在途 jobId，避免并发重复出题
  const existing = inFlightJobId(teacherId);
  if (existing != null) return existing;

  const store = getStore();
  const jobId = await store.createGenerationJob(teacherId, {
    knowledgePoint: params.knowledgePoint,
    difficulty: params.difficulty,
    language: params.language,
    type: params.type,
    examSys: params.examSys || "none",
    examLevel: params.examLevel ?? null,
    batchCounts: params.batchCounts ?? null,
  });

  const p = runJob(teacherId, jobId, params) as JobPromise;
  p._tid = teacherId;
  inFlight.set(jobId, p);
  return jobId;
}

async function runJob(teacherId: number, jobId: number, params: GenJobParams) {
  const store = getStore();
  const log = async (line: string) => {
    try {
      await store.appendJobLog(jobId, line.replace(/\n/g, " "));
    } catch {
      /* 日志落库失败不阻塞出题 */
    }
  };
  try {
    const result: { inserted: any[]; failures: any[] } =
      await generateQuestions(
        {
          knowledgePoint: params.knowledgePoint,
          difficulty: params.difficulty,
          language: params.language,
          headers: params.headers,
          teacherId,
          examSys: params.examSys,
          examLevel: params.examLevel,
          batchCounts: params.batchCounts,
          lessonText: params.lessonText,
          description: params.description,
          style: params.style,
          onProgress: async (lg) => {
            const line = `${lg.level === "ok" ? "✅" : lg.level === "fail" ? "❌" : lg.level === "done" ? "🏁" : ""} ${lg.text}`.trim();
            await log(line);
          },
        },
        params.type,
      );

    // 记录本次入库题目（供“全选本次新题”）
    const ids = (result.inserted || [])
      .map((i) => Number(i?.id))
      .filter((n) => Number.isFinite(n) && n > 0);
    await store.recordGenerationJobQuestions(jobId, ids);
    await store.finishGenerationJob(jobId, "done", result.inserted || [], result.failures || []);
    await log(`🏁 出题完成：成功入库 ${result.inserted.length} 道，验证未通过 ${result.failures.length} 道。`);
  } catch (e) {
    const err = e instanceof LlmError ? e.message : String((e as Error)?.message || e);
    try {
      await store.finishGenerationJob(jobId, "failed", [], [], err.slice(0, 500));
      await log(`❌ 出题任务失败：${err.slice(0, 120)}`);
    } catch {
      /* ignore */
    }
  } finally {
    inFlight.delete(jobId);
  }
}