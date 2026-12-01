// shortcut: in-memory per-process sliding window; swap for Redis in multi-instance prod
const buckets = new Map<string, number[]>();
const PRUNE_THRESHOLD = 200;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "127.0.0.1";
}

export function pruneRateLimitBuckets(
  windowMs = 60_000,
  now = Date.now(),
): number {
  const cutoff = now - windowMs;
  let removed = 0;
  for (const [key, timestamps] of buckets.entries()) {
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      buckets.delete(key);
      removed += 1;
    } else if (active.length !== timestamps.length) {
      buckets.set(key, active);
    }
  }
  return removed;
}

export function checkRateLimit(
  key: string,
  limit = 20,
  windowMs = 60_000,
  now = Date.now(),
): RateLimitResult {
  if (buckets.size >= PRUNE_THRESHOLD) {
    pruneRateLimitBuckets(windowMs, now);
  }
  const cutoff = now - windowMs;
  const active = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);
  if (active.length >= limit) {
    buckets.set(key, active);
    const oldest = active[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000),
    );
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }
  active.push(now);
  buckets.set(key, active);
  return {
    allowed: true,
    remaining: Math.max(0, limit - active.length),
    retryAfterSeconds: 0,
  };
}

export function clearRateLimits(): void {
  buckets.clear();
}
