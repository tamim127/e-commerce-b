import { Logger } from "@nestjs/common";
import { createHash } from "node:crypto";

/** Minimal client surface (ioredis compatible; mockable). */
export interface RedisEvalClient {
  status?: string;
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
}

/** INCR + PEXPIRE on the first hit; returns [count, pttl]. Atomic across API instances. */
export const WINDOW_LUA = `
local c = redis.call('INCR', KEYS[1])
local t = redis.call('PTTL', KEYS[1])
if c == 1 or t < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  t = tonumber(ARGV[1])
end
return {c, t}
`;

/**
 * Fixed-window limiter for public order tracking (D11): Redis when connected (shared across instances),
 * per-process memory when REDIS_URL is unset or Redis fails (fail to memory, never open).
 * Keys are SHA-256 hashed, so no IP address is stored in Redis. Key = `<keyPrefix>track:<sha256>`; the controller passes
 * A01's THROTTLE_KEY_PREFIX (default "kb:throttle:"), so environments sharing one Redis and test apps do not collide.
 */
export class TrackOrderLimiter {
  private readonly logger = new Logger(TrackOrderLimiter.name);
  private readonly memory = new Map<string, { count: number; resetAt: number }>();
  private lastWarn = 0;

  constructor(
    private readonly getClient: () => RedisEvalClient | null,
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly enabled = true,
    private readonly now: () => number = Date.now,
    private readonly keyPrefix = "kb:rl:",
    private readonly hooks: { onSuccess?: () => void; onFailure?: () => void } = {},
  ) {}

  static key(raw: string, keyPrefix = "kb:rl:"): string {
    return `${keyPrefix}track:${createHash("sha256").update(raw, "utf8").digest("hex")}`;
  }

  /** Counts a hit; returns seconds until reset when over the limit, else 0. */
  async hit(raw: string): Promise<number> {
    if (!this.enabled) return 0;
    const key = TrackOrderLimiter.key(raw, this.keyPrefix);
    let count: number;
    let ttlMs: number;
    const client = this.getClient();
    try {
      if (!client) throw new Error("no redis");
      const reply = (await client.eval(WINDOW_LUA, 1, key, this.windowMs)) as [number | string, number | string];
      count = Number(reply[0]);
      ttlMs = Math.max(0, Number(reply[1]));
      this.hooks.onSuccess?.();
    } catch (err) {
      if (client) {
        this.hooks.onFailure?.();
        this.warn(err);
      }
      ({ count, ttlMs } = this.memoryHit(key));
    }
    return count > this.limit ? Math.max(1, Math.ceil(ttlMs / 1000)) : 0;
  }

  private memoryHit(key: string): { count: number; ttlMs: number } {
    const t = this.now();
    if (this.memory.size > 10_000) for (const [k, v] of this.memory) if (v.resetAt <= t) this.memory.delete(k);
    const e = this.memory.get(key);
    if (!e || e.resetAt <= t) {
      this.memory.set(key, { count: 1, resetAt: t + this.windowMs });
      return { count: 1, ttlMs: this.windowMs };
    }
    e.count += 1;
    return { count: e.count, ttlMs: e.resetAt - t };
  }

  private warn(err: unknown): void {
    const t = Date.now();
    if (t - this.lastWarn < 60_000) return;
    this.lastWarn = t;
    this.logger.warn({ error: err instanceof Error ? err.message : String(err) }, "Redis track limiter failed; using in-memory fallback");
  }
}
