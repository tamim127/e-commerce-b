import { Inject, Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import Redis, { type RedisOptions } from "ioredis";
import { appConfig, type AppConfig } from "../../config/app.config";
import { CircuitBreaker } from "./circuit-breaker";

export type RedisHealth = { status: "up"; latencyMs: number } | { status: "down"; error: string } | { status: "disabled" };

/** Reconnect backoff: 100 ms, 200 ms, ... capped at 5 s; never gives up (the API keeps serving with fallbacks). */
export function redisRetryDelay(times: number): number {
  return Math.min(times * 100, 5000);
}

/** Connection options shared by the app and tests. Commands fail fast instead of hanging a request. */
export function redisOptions(commandTimeoutMs = 500): RedisOptions {
  return {
    lazyConnect: true,
    connectionName: "kroybela-api",
    connectTimeout: 5000,
    commandTimeout: commandTimeoutMs,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: true,
    retryStrategy: redisRetryDelay,
  };
}

/** Strips credentials from a Redis URL for logs. */
export function maskRedisUrl(url: string): string {
  return url.replace(/\/\/([^@/]*)@/, "//***@");
}

/**
 * Global Redis connection (D11). `client` is null when REDIS_URL is not set (dev/test only): consumers must then
 * use an in-memory fallback. The connection is opened in the background on boot (lazy, never blocks startup);
 * `/health/ready` reports it. Closed with QUIT on shutdown.
 *
 * Consumers: prefix keys with their module (`auth:login:<ip>`, `orders:track:<ip>`), always set a TTL, and
 * handle command errors (Redis down) by failing open/closed deliberately.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(RedisService.name);
  readonly client: Redis | null;
  private lastErrorLog = 0;
  /** Opens after repeated command failures so a dead Redis costs at most a few commandTimeout waits, not one per request. */
  readonly breaker: CircuitBreaker;

  constructor(@Inject(appConfig.KEY) cfg: AppConfig) {
    this.breaker = new CircuitBreaker(cfg.redis.breakerFailures, cfg.redis.breakerCooldownMs);
    if (!cfg.redisUrl) {
      this.client = null;
      this.logger.warn("REDIS_URL is not set: rate limits and counters use in-memory storage (correct for ONE API instance only)");
      return;
    }
    this.client = new Redis(cfg.redisUrl, redisOptions(cfg.redis.commandTimeoutMs));
    this.client.on("error", (err: Error) => {
      // ioredis emits an error per failed reconnect: log at most every 30 s.
      const now = Date.now();
      if (now - this.lastErrorLog > 30_000) {
        this.lastErrorLog = now;
        this.logger.warn({ err: err.message, url: maskRedisUrl(cfg.redisUrl ?? "") }, "Redis connection error");
      }
    });
    this.client.on("ready", () => this.logger.log(`Redis connected (${maskRedisUrl(cfg.redisUrl ?? "")})`));
  }

  get enabled(): boolean {
    return this.client !== null;
  }

  /**
   * The client when Redis can be used RIGHT NOW: connected (`ready`; while reconnecting commands would sit in the offline
   * queue until they time out) and the circuit breaker allows a call. Null otherwise: use the in-memory fallback.
   * Report the outcome of every call with `reportSuccess()` / `reportFailure()`.
   */
  usable(): Redis | null {
    const c = this.client;
    if (!c || c.status !== "ready") return null;
    return this.breaker.allow() ? c : null;
  }

  reportSuccess(): void {
    this.breaker.success();
  }

  reportFailure(): void {
    if (this.breaker.failure())
      this.logger.warn("Redis circuit breaker OPEN: rate limits use the in-memory fallback until Redis answers again");
  }

  /**
   * Opens the connection and waits for it for at most 2 s, so the first requests after a boot are counted in Redis (shared
   * limits) instead of memory. Never fatal: when Redis is not reachable the API starts anyway and keeps retrying.
   */
  async onModuleInit(): Promise<void> {
    if (this.client && this.client.status === "wait") {
      let timer: NodeJS.Timeout | undefined;
      const connecting = this.client.connect().catch((err: unknown) => {
        this.logger.warn(
          { err: err instanceof Error ? err.message : String(err) },
          "Redis not reachable at startup; retrying in background",
        );
      });
      await Promise.race([connecting, new Promise<void>((resolve) => (timer = setTimeout(resolve, 2000)))]);
      if (timer) clearTimeout(timer);
    }
  }

  /** PING with a timeout, for readiness checks. */
  async ping(timeoutMs = 1000): Promise<RedisHealth> {
    if (!this.client) return { status: "disabled" };
    const started = Date.now();
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.client.ping(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("redis ping timed out")), timeoutMs);
        }),
      ]);
      return { status: "up", latencyMs: Date.now() - started };
    } catch (err) {
      return { status: "down", error: err instanceof Error ? err.message : String(err) };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async onApplicationShutdown(): Promise<void> {
    if (!this.client || this.client.status === "end") return;
    try {
      if (this.client.status === "ready") await this.client.quit();
      else this.client.disconnect(false);
    } catch {
      this.client.disconnect(false);
    }
  }
}
