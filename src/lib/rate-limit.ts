// 轻量内存滑动窗口限流。
// 说明：本项目为单实例常驻 Node（自定义 server），进程内 Map 即可生效；
// 若未来改为多实例/Serverless，需替换为 Redis 等共享存储实现。
type Bucket = { count: number; resetAt: number };

const globalForRL = globalThis as unknown as { __rlBuckets?: Map<string, Bucket> };
const buckets = globalForRL.__rlBuckets ?? (globalForRL.__rlBuckets = new Map<string, Bucket>());

// 防止内存无限增长：bucket 过多时清理已过期的项。
function gc(now: number) {
  if (buckets.size < 5000) return;
  for (const [k, v] of buckets) {
    if (v.resetAt <= now) buckets.delete(k);
  }
}

export type RateResult = { ok: boolean; remaining: number; retryAfterSec: number };

/**
 * 固定窗口计数限流。
 * @param key 限流维度（如 `login:student:1.2.3.4`）
 * @param limit 窗口内允许的最大次数
 * @param windowMs 窗口时长（毫秒）
 */
export function rateLimit(key: string, limit: number, windowMs: number): RateResult {
  const now = Date.now();
  gc(now);
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterSec: 0 };
  }
  if (b.count >= limit) {
    return { ok: false, remaining: 0, retryAfterSec: Math.max(1, Math.ceil((b.resetAt - now) / 1000)) };
  }
  b.count += 1;
  return { ok: true, remaining: limit - b.count, retryAfterSec: 0 };
}

/** 取客户端 IP（经反向代理时读 x-forwarded-for）。 */
export function clientIp(request: Request): string {
  const xf = request.headers.get("x-forwarded-for");
  if (xf) return xf.split(",")[0].trim();
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}
