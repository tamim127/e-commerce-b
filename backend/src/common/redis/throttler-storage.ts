import { Logger, type OnApplicationShutdown } from "@nestjs/common";
import { ThrottlerStorageService, type ThrottlerStorage } from "@nestjs/throttler";
import type { ThrottlerStorageRecord } from "@nestjs/throttler/dist/throttler-storage-record.interface";
import { ThrottlerStorageRedisService } from "@nest-lab/throttler-storage-redis";
import type { RedisService } from "./redis.service";

/**
 * Throttler storage used by the global ThrottlerModule:
 * - REDIS_URL set: counters in Redis (shared across API instances). If a Redis command fails (Redis down), that
 *   request is counted in memory instead, so the API keeps serving and still limits per instance (fail-soft;
 *   readiness reports Redis down so the orchestrator/alerting notices).
 * - REDIS_URL unset: in-memory only (dev/test).
 */
export class ResilientThrottlerStorage implements ThrottlerStorage, OnApplicationShutdown {
  private readonly logger = new Logger("ThrottlerStorage");
  private readonly memory = new ThrottlerStorageService();
  private readonly redis: ThrottlerStorageRedisService | null;
  private lastWarn = 0;

  constructor(
    private readonly redisService: RedisService,
    private readonly keyPrefix = "kb:throttle:",
  ) {
    // Passing the shared client means the storage never closes it; RedisService owns its lifecycle.
    this.redis = redisService.client ? new ThrottlerStorageRedisService(redisService.client) : null;
  }

  get backend(): "redis" | "memory" {
    return this.redis ? "redis" : "memory";
  }

  async increment(key: string, ttl: number, limit: number, blockDuration: number, throttlerName: string): Promise<ThrottlerStorageRecord> {
    if (this.redis && this.redisService.usable()) {
      try {
        const record = await this.redis.increment(this.keyPrefix + key, ttl, limit, blockDuration, throttlerName);
        this.redisService.reportSuccess();
        return record;
      } catch (err) {
        this.redisService.reportFailure();
        const now = Date.now();
        if (now - this.lastWarn > 30_000) {
          this.lastWarn = now;
          this.logger.warn({ err: err instanceof Error ? err.message : String(err) }, "Redis throttler storage failed; counting in memory");
        }
      }
    }
    return this.memory.increment(key, ttl, limit, blockDuration, throttlerName);
  }

  onApplicationShutdown(): void {
    this.memory.onApplicationShutdown();
  }
}
