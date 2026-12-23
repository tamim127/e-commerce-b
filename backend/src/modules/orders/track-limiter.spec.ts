import { TrackOrderLimiter, type RedisEvalClient } from "./track-limiter";

describe("TrackOrderLimiter", () => {
  it("limits in memory when no Redis client is available", async () => {
    let now = 0;
    const l = new TrackOrderLimiter(
      () => null,
      2,
      60_000,
      true,
      () => now,
    );
    expect(await l.hit("ip")).toBe(0);
    expect(await l.hit("ip")).toBe(0);
    expect(await l.hit("ip")).toBe(60);
    expect(await l.hit("other")).toBe(0);
    now = 60_000;
    expect(await l.hit("ip")).toBe(0);
  });

  it("uses Redis counts and hashes the key", async () => {
    const calls: unknown[][] = [];
    const client: RedisEvalClient = { eval: async (...args) => (calls.push(args), [3, 4500]) };
    const l = new TrackOrderLimiter(() => client, 2, 600_000);
    expect(await l.hit("127.0.0.1")).toBe(5);
    expect(calls[0][2]).toBe(TrackOrderLimiter.key("127.0.0.1"));
    expect(String(calls[0][2])).not.toContain("127.0.0.1");
  });

  it("falls back to memory when Redis fails, and can be disabled", async () => {
    const client: RedisEvalClient = { eval: async () => Promise.reject(new Error("down")) };
    const l = new TrackOrderLimiter(() => client, 1, 1000);
    expect(await l.hit("k")).toBe(0);
    expect(await l.hit("k")).toBeGreaterThan(0);
    const off = new TrackOrderLimiter(() => null, 0, 1000, false);
    expect(await off.hit("k")).toBe(0);
  });
});

/**
 * Opt-in check against a real Redis (A05 uses DB 12 only):
 *   TRACK_LIMITER_REDIS_URL=redis://127.0.0.1:6379/12 npx jest src/modules/orders/track-limiter.spec.ts
 * Uses a random key prefix and deletes only its own keys (never FLUSHDB).
 */
const liveUrl = process.env.TRACK_LIMITER_REDIS_URL;
(liveUrl ? describe : describe.skip)("TrackOrderLimiter against real Redis", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Redis = require("ioredis") as typeof import("ioredis").default;
  const prefix = `kb:test:a05:${Math.random().toString(36).slice(2, 10)}:`;
  let client: InstanceType<typeof Redis>;

  beforeAll(async () => {
    if (!/\/12$/.test(liveUrl ?? "")) throw new Error("TRACK_LIMITER_REDIS_URL must point at Redis DB 12");
    client = new Redis(liveUrl as string, { lazyConnect: true, maxRetriesPerRequest: 1 });
    await client.connect();
  });

  afterAll(async () => {
    const keys = await client.keys(`${prefix}*`);
    if (keys.length) await client.del(...keys);
    await client.quit();
  });

  it("counts atomically across two limiter instances (two API processes), sets a TTL and stores no raw IP", async () => {
    const a = new TrackOrderLimiter(() => client, 3, 60_000, true, Date.now, prefix);
    const b = new TrackOrderLimiter(() => client, 3, 60_000, true, Date.now, prefix);
    const results = await Promise.all([a.hit("track:198.51.100.7"), b.hit("track:198.51.100.7"), a.hit("track:198.51.100.7")]);
    expect(results).toEqual([0, 0, 0]);
    const over = await b.hit("track:198.51.100.7");
    expect(over).toBeGreaterThan(0);
    expect(over).toBeLessThanOrEqual(60);
    const key = TrackOrderLimiter.key("track:198.51.100.7", prefix);
    expect(await client.get(key)).toBe("4");
    const ttl = await client.pttl(key);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(60_000);
    const keys = await client.keys(`${prefix}*`);
    expect(keys).toEqual([key]);
    expect(keys.join()).not.toContain("198.51.100.7");
    expect(await a.hit("track:203.0.113.1")).toBe(0);
  });

  it("window resets after expiry", async () => {
    const l = new TrackOrderLimiter(() => client, 1, 300, true, Date.now, prefix);
    expect(await l.hit("reset")).toBe(0);
    expect(await l.hit("reset")).toBeGreaterThan(0);
    await new Promise((r) => setTimeout(r, 450));
    expect(await l.hit("reset")).toBe(0);
  });
});
