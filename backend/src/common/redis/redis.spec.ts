import { buildAppConfig, type AppConfig } from "../../config/app.config";
import { maskRedisUrl, redisOptions, redisRetryDelay, RedisService } from "./redis.service";
import { ResilientThrottlerStorage } from "./throttler-storage";

const base = { DATABASE_URL: "postgresql://u:p@localhost:5432/db" };
const cfg = (env: Record<string, string> = {}) => buildAppConfig({ ...base, ...env }) as AppConfig;

describe("Redis config", () => {
  it("is optional outside production", () => {
    expect(cfg().redisUrl).toBeUndefined();
    expect(cfg({ REDIS_URL: "redis://127.0.0.1:6379/0" }).redisUrl).toBe("redis://127.0.0.1:6379/0");
  });
  it("is required in production", () => {
    expect(() => cfg({ NODE_ENV: "production" })).toThrow(/REDIS_URL is required/);
    const prod = { NODE_ENV: "production", TRUST_PROXY: "1", APP_URL: "https://shop.example.com" };
    expect(cfg({ ...prod, REDIS_URL: "rediss://user:pw@cache:6380" }).redisUrl).toBe("rediss://user:pw@cache:6380");
  });
  it("rejects non-redis URLs", () => {
    expect(() => cfg({ REDIS_URL: "http://x" })).toThrow(/REDIS_URL/);
  });
  it("has a throttle key prefix", () => {
    expect(cfg().throttle.keyPrefix).toBe("kb:throttle:");
  });
});

describe("RedisService", () => {
  it("helpers", () => {
    expect(maskRedisUrl("redis://user:secret@host:6379/0")).toBe("redis://***@host:6379/0");
    expect(maskRedisUrl("redis://host:6379")).toBe("redis://host:6379");
    expect(redisRetryDelay(1)).toBe(100);
    expect(redisRetryDelay(1000)).toBe(5000);
    expect(redisOptions()).toMatchObject({ lazyConnect: true, maxRetriesPerRequest: 1, commandTimeout: 500 });
    expect(redisOptions(250)).toMatchObject({ commandTimeout: 250 });
  });

  it("is disabled without REDIS_URL", async () => {
    const svc = new RedisService(cfg());
    expect(svc.client).toBeNull();
    expect(svc.enabled).toBe(false);
    expect(await svc.ping()).toEqual({ status: "disabled" });
    await expect(svc.onApplicationShutdown()).resolves.toBeUndefined();
  });

  it("creates a lazy client (no connection until init) and closes it", async () => {
    const svc = new RedisService(cfg({ REDIS_URL: "redis://127.0.0.1:1/0" }));
    expect(svc.client?.status).toBe("wait");
    await svc.onApplicationShutdown();
    expect(svc.client?.status).toBe("end");
  });
});

describe("ResilientThrottlerStorage", () => {
  it("uses memory when Redis is disabled", async () => {
    const storage = new ResilientThrottlerStorage(new RedisService(cfg()));
    expect(storage.backend).toBe("memory");
    const r1 = await storage.increment("k", 60_000, 2, 60_000, "default");
    const r2 = await storage.increment("k", 60_000, 2, 60_000, "default");
    const r3 = await storage.increment("k", 60_000, 2, 60_000, "default");
    expect([r1.totalHits, r2.totalHits, r3.totalHits]).toEqual([1, 2, 3]);
    expect(r3.isBlocked).toBe(true);
    storage.onApplicationShutdown();
  });

  it("falls back to memory when a Redis command fails", async () => {
    const svc = new RedisService(cfg({ REDIS_URL: "redis://127.0.0.1:1/0" }));
    const storage = new ResilientThrottlerStorage(svc, "p:");
    expect(storage.backend).toBe("redis");
    const failing = jest.fn().mockRejectedValue(new Error("connection refused"));
    (storage as unknown as { redis: { increment: typeof failing } }).redis.increment = failing;
    jest.spyOn(svc, "usable").mockReturnValue(svc.client); // pretend the client is ready: only the command fails
    const r = await storage.increment("ip", 60_000, 5, 60_000, "default");
    expect(failing).toHaveBeenCalledWith("p:ip", 60_000, 5, 60_000, "default");
    expect(r.totalHits).toBe(1);
    storage.onApplicationShutdown();
    await svc.onApplicationShutdown();
  });
});
