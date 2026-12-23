import { AppError } from "@/common/contracts";

/**
 * Fixed-window in-memory limiter used for auth endpoints (5/min per IP+email by default).
 * Per-process: with several API instances behind a load balancer the effective limit is
 * N x limit; replace the store with Redis before horizontal scaling (documented in api-auth.md).
 */
export class FixedWindowLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
    private readonly enabled = true,
  ) {}

  /** Counts a hit; returns seconds until reset when over the limit, else 0. */
  hit(key: string): number {
    if (!this.enabled) return 0;
    const t = this.now();
    if (this.hits.size > 10_000) this.sweep(t);
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= t) {
      this.hits.set(key, { count: 1, resetAt: t + this.windowMs });
      return 0;
    }
    entry.count += 1;
    return entry.count > this.limit ? Math.max(1, Math.ceil((entry.resetAt - t) / 1000)) : 0;
  }

  /** Throws 429 RATE_LIMITED (retryAfter in details; the controller sets the Retry-After header). */
  consume(key: string): void {
    const retryAfter = this.hit(key);
    if (retryAfter > 0) {
      throw new AppError(429, "RATE_LIMITED", "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।", { details: { retryAfter } });
    }
  }

  reset(key: string): void {
    this.hits.delete(key);
  }

  private sweep(t: number): void {
    for (const [k, v] of this.hits) if (v.resetAt <= t) this.hits.delete(k);
  }
}
