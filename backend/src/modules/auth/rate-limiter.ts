import { Logger } from "@nestjs/common";
import { AppError } from "@/common/contracts";
import { hashToken } from "./crypto.util";

/** Result of counting one hit in a fixed window. */
export interface HitResult {
  count: number;
  /** Milliseconds until the window resets. */
  ttlMs: number;
}

/** Storage behind the auth limiter. Implementations must count atomically. */
export interface RateLimitStore {
  readonly kind: "memory" | "redis";
  hit(key: string, windowMs: number): Promise<HitResult>;
  /** Current count without counting (count 0 when the key does not exist). */
  peek(key: string): Promise<HitResult>;
  reset(key: string): Promise<void>;
}

/** Per-process store (tests, single instance, and fallback when Redis is not configured or fails). */
export class MemoryRateLimitStore implements RateLimitStore {
  readonly kind = "memory" as const;
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  async hit(key: string, windowMs: number): Promise<HitResult> {
    const t = this.now();
    if (this.hits.size > 10_000) this.sweep(t);
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= t) {
      this.hits.set(key, { count: 1, resetAt: t + windowMs });
      return { count: 1, ttlMs: windowMs };
    }
    entry.count += 1;
    return { count: entry.count, ttlMs: entry.resetAt - t };
  }

  async peek(key: string): Promise<HitResult> {
    const entry = this.hits.get(key);
    const t = this.now();
    if (!entry || entry.resetAt <= t) return { count: 0, ttlMs: 0 };
    return { count: entry.count, ttlMs: entry.resetAt - t };
  }

  async reset(key: string): Promise<void> {
    this.hits.delete(key);
  }

  private sweep(t: number): void {
    for (const [k, v] of this.hits) if (v.resetAt <= t) this.hits.delete(k);
  }
}

/** Minimal part of an ioredis client the store needs (makes it mockable). */
export interface RedisLike {
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
}

/**
 * Atomic fixed window: INCR, set PEXPIRE on the first hit (or if a key somehow has no TTL), return
 * [count, pttl]. One round trip, safe under concurrency across API instances.
 */
export const FIXED_WINDOW_LUA = `
local c = redis.call('INCR', KEYS[1])
local t = redis.call('PTTL', KEYS[1])
if c == 1 or t < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  t = tonumber(ARGV[1])
end
return {c, t}
`;

/** Reads count and TTL without changing anything: [count, pttl]. */
export const PEEK_LUA = `
local c = redis.call('GET', KEYS[1])
if not c then return {0, 0} end
return {tonumber(c), redis.call('PTTL', KEYS[1])}
`;

export class RedisRateLimitStore implements RateLimitStore {
  readonly kind = "redis" as const;
  constructor(private readonly client: RedisLike) {}

  async hit(key: string, windowMs: number): Promise<HitResult> {
    const reply = (await this.client.eval(FIXED_WINDOW_LUA, 1, key, windowMs)) as [number | string, number | string];
    return { count: Number(reply[0]), ttlMs: Math.max(0, Number(reply[1])) };
  }

  async peek(key: string): Promise<HitResult> {
    const reply = (await this.client.eval(PEEK_LUA, 1, key)) as [number | string, number | string];
    return { count: Number(reply[0]), ttlMs: Math.max(0, Number(reply[1])) };
  }

  async reset(key: string): Promise<void> {
    await this.client.del(key);
  }
}

/**
 * Uses Redis when a client is available (resolved on every call, so a client that connects later is
 * picked up) and falls back to memory when there is none or a Redis call fails. Failing to memory
 * (not open) keeps brute-force protection per instance during a Redis outage.
 */
export class FallbackRateLimitStore implements RateLimitStore {
  private readonly logger = new Logger("AuthRateLimit");
  private lastWarn = 0;

  constructor(
    private readonly getRedis: () => RedisLike | null | undefined,
    private readonly memory: RateLimitStore = new MemoryRateLimitStore(),
    /** Circuit-breaker hooks (RedisService.reportSuccess / reportFailure). */
    private readonly hooks: { onSuccess?: () => void; onFailure?: () => void } = {},
  ) {}

  get kind(): "memory" | "redis" {
    return this.getRedis() ? "redis" : "memory";
  }

  async hit(key: string, windowMs: number): Promise<HitResult> {
    const client = this.getRedis();
    if (client) {
      try {
        const r = await new RedisRateLimitStore(client).hit(key, windowMs);
        this.hooks.onSuccess?.();
        return r;
      } catch (err) {
        this.hooks.onFailure?.();
        this.warn(err);
      }
    }
    return this.memory.hit(key, windowMs);
  }

  async peek(key: string): Promise<HitResult> {
    const client = this.getRedis();
    if (client) {
      try {
        const r = await new RedisRateLimitStore(client).peek(key);
        this.hooks.onSuccess?.();
        return r;
      } catch (err) {
        this.hooks.onFailure?.();
        this.warn(err);
      }
    }
    return this.memory.peek(key);
  }

  async reset(key: string): Promise<void> {
    const client = this.getRedis();
    if (client) {
      try {
        await new RedisRateLimitStore(client).reset(key);
        this.hooks.onSuccess?.();
      } catch (err) {
        this.hooks.onFailure?.();
        this.warn(err);
      }
    }
    await this.memory.reset(key);
  }

  private warn(err: unknown): void {
    const now = Date.now();
    if (now - this.lastWarn < 60_000) return;
    this.lastWarn = now;
    this.logger.warn(
      { error: err instanceof Error ? err.message : String(err) },
      "Redis rate-limit store failed; using in-memory fallback",
    );
  }
}

export const RATE_LIMIT_PREFIX = "kb:rl:auth:";

/** Redis/memory key. The caller's key (IP, email, user id) is hashed so no PII is stored in Redis. */
export function rateLimitKey(name: string, key: string): string {
  return `${RATE_LIMIT_PREFIX}${name}:${hashToken(key)}`;
}

/** Fixed-window limiter for auth endpoints (THROTTLE_AUTH_LIMIT per THROTTLE_AUTH_TTL_MS), Redis or memory. */
export class AuthRateLimiter {
  constructor(
    readonly name: string,
    private readonly store: RateLimitStore,
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly enabled = true,
  ) {}

  /** Counts a hit; returns seconds until reset when over the limit, else 0. */
  async hit(key: string): Promise<number> {
    if (!this.enabled) return 0;
    const { count, ttlMs } = await this.store.hit(rateLimitKey(this.name, key), this.windowMs);
    return count > this.limit ? Math.max(1, Math.ceil(ttlMs / 1000)) : 0;
  }

  /** Throws 429 RATE_LIMITED (retryAfter in details; the controller sets the Retry-After header). */
  async consume(key: string): Promise<void> {
    const retryAfter = await this.hit(key);
    if (retryAfter > 0) {
      throw new AppError(429, "RATE_LIMITED", "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।", { details: { retryAfter } });
    }
  }

  /**
   * Blocked check WITHOUT counting: seconds until reset when `limit` or more hits are already recorded, else 0.
   * Pair with `hit()` on failures only (login lockout: count wrong passwords, block before verifying the next one).
   */
  async blocked(key: string): Promise<number> {
    if (!this.enabled) return 0;
    const { count, ttlMs } = await this.store.peek(rateLimitKey(this.name, key));
    return count >= this.limit ? Math.max(1, Math.ceil(ttlMs / 1000)) : 0;
  }

  /** Like `consume` but only checks (does not count). Throws 429 RATE_LIMITED when blocked. */
  async assertNotBlocked(key: string): Promise<void> {
    const retryAfter = await this.blocked(key);
    if (retryAfter > 0) {
      throw new AppError(429, "RATE_LIMITED", "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।", { details: { retryAfter } });
    }
  }

  reset(key: string): Promise<void> {
    return this.store.reset(rateLimitKey(this.name, key));
  }
}

/**
 * Synchronous in-memory limiter (the first API of this file). Per process only; prefer the
 * store-backed AuthRateLimiter / FixedWindowLimiter for anything that must be shared across instances.
 */
export class MemoryFixedWindowLimiter {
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
    if (this.hits.size > 10_000) for (const [k, v] of this.hits) if (v.resetAt <= t) this.hits.delete(k);
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= t) {
      this.hits.set(key, { count: 1, resetAt: t + this.windowMs });
      return 0;
    }
    entry.count += 1;
    return entry.count > this.limit ? Math.max(1, Math.ceil((entry.resetAt - t) / 1000)) : 0;
  }

  consume(key: string): void {
    const retryAfter = this.hit(key);
    if (retryAfter > 0) {
      throw new AppError(429, "RATE_LIMITED", "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।", { details: { retryAfter } });
    }
  }

  reset(key: string): void {
    this.hits.delete(key);
  }
}

/** Store-backed limiter under its original export name (used by A05's track-order limiter). */
export { AuthRateLimiter as FixedWindowLimiter };

export const AUTH_RATE_LIMIT_STORE = Symbol("AUTH_RATE_LIMIT_STORE");
