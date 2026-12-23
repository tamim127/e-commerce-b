import {
  AuthRateLimiter,
  FallbackRateLimitStore,
  FIXED_WINDOW_LUA,
  MemoryRateLimitStore,
  RATE_LIMIT_PREFIX,
  rateLimitKey,
  RedisRateLimitStore,
  type RedisLike,
} from "./rate-limiter";

/** In-process fake that emulates the Lua script's INCR/PEXPIRE semantics with a controllable clock. */
function fakeRedis(clock: { now: number }) {
  const data = new Map<string, { count: number; expiresAt: number }>();
  const client = {
    eval: jest.fn(async (script: string, numKeys: number, key: string, windowMs: number) => {
      expect(script).toBe(FIXED_WINDOW_LUA);
      expect(numKeys).toBe(1);
      const e = data.get(key);
      if (!e || e.expiresAt <= clock.now) {
        data.set(key, { count: 1, expiresAt: clock.now + Number(windowMs) });
        return [1, Number(windowMs)];
      }
      e.count += 1;
      return [e.count, e.expiresAt - clock.now];
    }),
    del: jest.fn(async (key: string) => (data.delete(key) ? 1 : 0)),
  };
  return { client, data };
}

describe("rateLimitKey", () => {
  it("prefixes kb:rl:auth: and hashes the caller key (no PII in Redis)", () => {
    const k = rateLimitKey("login", "127.0.0.1|rahim@example.test");
    expect(k.startsWith(`${RATE_LIMIT_PREFIX}login:`)).toBe(true);
    expect(k).not.toContain("rahim");
    expect(k).toMatch(/^kb:rl:auth:login:[0-9a-f]{64}$/);
  });
});

describe("MemoryRateLimitStore", () => {
  it("counts within a window and resets after it", async () => {
    let now = 1_000;
    const s = new MemoryRateLimitStore(() => now);
    await expect(s.hit("k", 60_000)).resolves.toEqual({ count: 1, ttlMs: 60_000 });
    now += 20_000;
    await expect(s.hit("k", 60_000)).resolves.toEqual({ count: 2, ttlMs: 40_000 });
    now += 40_000;
    await expect(s.hit("k", 60_000)).resolves.toEqual({ count: 1, ttlMs: 60_000 });
    await s.reset("k");
    await expect(s.hit("k", 60_000)).resolves.toMatchObject({ count: 1 });
  });
});

describe("RedisRateLimitStore", () => {
  it("runs the atomic Lua script and parses string replies", async () => {
    const client: RedisLike = { eval: jest.fn().mockResolvedValue(["3", "41000"]), del: jest.fn().mockResolvedValue(1) };
    const s = new RedisRateLimitStore(client);
    await expect(s.hit("kb:rl:auth:login:x", 60_000)).resolves.toEqual({ count: 3, ttlMs: 41_000 });
    expect(client.eval).toHaveBeenCalledWith(FIXED_WINDOW_LUA, 1, "kb:rl:auth:login:x", 60_000);
    await s.reset("kb:rl:auth:login:x");
    expect(client.del).toHaveBeenCalledWith("kb:rl:auth:login:x");
  });
  it("Lua script sets the expiry on the first hit and repairs keys without TTL", () => {
    expect(FIXED_WINDOW_LUA).toContain("INCR");
    expect(FIXED_WINDOW_LUA).toMatch(/c == 1 or t < 0/);
    expect(FIXED_WINDOW_LUA).toContain("PEXPIRE");
  });
});

describe("FallbackRateLimitStore", () => {
  it("uses Redis when a client is available", async () => {
    const clock = { now: 0 };
    const { client } = fakeRedis(clock);
    const memory = new MemoryRateLimitStore();
    const memHit = jest.spyOn(memory, "hit");
    const s = new FallbackRateLimitStore(() => client, memory);
    expect(s.kind).toBe("redis");
    await s.hit("k", 1000);
    expect(client.eval).toHaveBeenCalledTimes(1);
    expect(memHit).not.toHaveBeenCalled();
  });
  it("uses memory when there is no client", async () => {
    const s = new FallbackRateLimitStore(() => null);
    expect(s.kind).toBe("memory");
    await expect(s.hit("k", 1000)).resolves.toMatchObject({ count: 1 });
  });
  it("falls back to memory (fail closed per instance) when Redis errors, and warns", async () => {
    const client: RedisLike = {
      eval: jest.fn().mockRejectedValue(new Error("ECONNREFUSED")),
      del: jest.fn().mockRejectedValue(new Error("x")),
    };
    const s = new FallbackRateLimitStore(() => client);
    const warn = jest.spyOn((s as unknown as { logger: { warn: () => void } }).logger, "warn").mockImplementation(() => undefined);
    await expect(s.hit("k", 1000)).resolves.toMatchObject({ count: 1 });
    await expect(s.hit("k", 1000)).resolves.toMatchObject({ count: 2 });
    await expect(s.reset("k")).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1); // throttled to once a minute
  });
  it("picks up a client that becomes available later", async () => {
    let client: RedisLike | null = null;
    const s = new FallbackRateLimitStore(() => client);
    expect(s.kind).toBe("memory");
    client = fakeRedis({ now: 0 }).client;
    expect(s.kind).toBe("redis");
  });
});

describe("AuthRateLimiter", () => {
  it("allows `limit` hits, then 429 with retryAfter from the store TTL; namespaces are separate", async () => {
    const clock = { now: 0 };
    const { client, data } = fakeRedis(clock);
    const store = new RedisRateLimitStore(client);
    const login = new AuthRateLimiter("login", store, 5, 60_000);
    const reset = new AuthRateLimiter("reset", store, 5, 60_000);
    for (let i = 0; i < 5; i++) await expect(login.consume("ip|a@example.test")).resolves.toBeUndefined();
    clock.now = 15_000;
    await expect(login.hit("ip|a@example.test")).resolves.toBe(45);
    try {
      await login.consume("ip|a@example.test");
      throw new Error("expected 429");
    } catch (err) {
      expect((err as { getStatus(): number }).getStatus()).toBe(429);
      expect((err as { details: { retryAfter: number } }).details.retryAfter).toBe(45);
    }
    await expect(reset.consume("ip|a@example.test")).resolves.toBeUndefined();
    expect([...data.keys()].every((k) => k.startsWith("kb:rl:auth:"))).toBe(true);
    clock.now = 60_001;
    await expect(login.consume("ip|a@example.test")).resolves.toBeUndefined();
    await login.reset("ip|a@example.test");
  });
  it("does nothing when disabled", async () => {
    const store = new MemoryRateLimitStore();
    const hit = jest.spyOn(store, "hit");
    const l = new AuthRateLimiter("login", store, 1, 60_000, false);
    for (let i = 0; i < 5; i++) await expect(l.hit("k")).resolves.toBe(0);
    expect(hit).not.toHaveBeenCalled();
  });
});
