/** Fixed-window, in-memory request limiter. Counts are per process. */
import { AppError } from '../lib/errors';

export function rateLimiter({ windowMs, limit, message }: { windowMs: number; limit: number; message: string }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  let sweepAt = 0;

  return (key: string, now = Date.now()) => {
    if (now >= sweepAt) {
      for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      sweepAt = now + windowMs;
    }
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) hits.set(key, (entry = { count: 0, resetAt: now + windowMs }));
    if (++entry.count > limit) throw new AppError(429, message);
  };
}

export type RateLimiter = ReturnType<typeof rateLimiter>;
