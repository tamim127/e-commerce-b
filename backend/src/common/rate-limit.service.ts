import { Inject, Injectable } from "@nestjs/common";
import type { Response } from "express";
import { appConfig, type AppConfig } from "../config/app.config";
import { AuthRateLimiter, FallbackRateLimitStore, type RedisLike } from "../modules/auth/rate-limiter";
import { AppError } from "./contracts";
import { RedisService } from "./redis/redis.service";

/**
 * Factory for store-backed fixed-window limiters (Redis when usable, memory otherwise, circuit-breaker aware).
 * Names are prefixed with THROTTLE_KEY_PREFIX, so environments or tests sharing one Redis do not collide.
 * Disabled entirely by THROTTLE_ENABLED=false.
 */
@Injectable()
export class RateLimitService {
  private readonly store: FallbackRateLimitStore;

  constructor(
    redis: RedisService,
    @Inject(appConfig.KEY) private readonly cfg: AppConfig,
  ) {
    this.store = new FallbackRateLimitStore(() => redis.usable() as unknown as RedisLike | null, undefined, {
      onSuccess: () => redis.reportSuccess(),
      onFailure: () => redis.reportFailure(),
    });
  }

  create(name: string, limit: number, windowMs: number): AuthRateLimiter {
    return new AuthRateLimiter(`${this.cfg.throttle.keyPrefix}${name}`, this.store, limit, windowMs, this.cfg.throttle.enabled);
  }
}

/** Counts a hit; on 429 sets `Retry-After` (when a response is given) and rethrows. */
export async function consumeLimit(limiter: AuthRateLimiter, key: string, res?: Response): Promise<void> {
  try {
    await limiter.consume(key);
  } catch (err) {
    if (res && err instanceof AppError) {
      const retry = (err.details as { retryAfter?: number } | undefined)?.retryAfter;
      if (retry) res.setHeader("Retry-After", String(retry));
    }
    throw err;
  }
}
