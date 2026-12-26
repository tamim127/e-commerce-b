import type { NextFunction, Request, Response } from "express";
import { buildPoolConfig } from "../prisma/prisma.service";
import { buildAppConfig } from "../config/app.config";
import { assertSeedableAccount, isDemoAccountEmail } from "./demo-accounts";
import { ipRateKey } from "./client-ip";
import { CircuitBreaker } from "./redis/circuit-breaker";
import { isProtectedPath, loadSheddingMiddleware } from "./load-shed";
import { isAllowedImageUrl, parseAllowedImageHosts } from "../modules/catalog/domain/image-url";
import { redactedMailFields, REDACTED_BODY, TOKEN_MAIL_TEMPLATES } from "../modules/mail/mail-redaction";
import { stripGuestToken } from "../modules/orders/orders.controller";
import { RedisService } from "./redis/redis.service";

const cfg = (env: Record<string, string> = {}) => buildAppConfig({ DATABASE_URL: "postgresql://u:p@localhost:5432/db", ...env });

describe("ipRateKey (IPv6 clients are keyed by /64)", () => {
  it("keeps IPv4 and IPv4-mapped IPv6 as dotted addresses", () => {
    expect(ipRateKey("203.0.113.9")).toBe("203.0.113.9");
    expect(ipRateKey("::ffff:203.0.113.9")).toBe("203.0.113.9");
    expect(ipRateKey(undefined)).toBe("unknown");
  });
  it("collapses every address of one /64 into one key", () => {
    const a = ipRateKey("2001:db8:abcd:12::1");
    const b = ipRateKey("2001:db8:abcd:12:ffff:ffff:ffff:ffff");
    const c = ipRateKey("2001:0DB8:ABCD:0012:0:0:0:5");
    expect(a).toBe("2001:0db8:abcd:0012::/64");
    expect(b).toBe(a);
    expect(c).toBe(a);
  });
  it("separates different /64 prefixes and expands :: correctly", () => {
    expect(ipRateKey("2001:db8:abcd:13::1")).not.toBe(ipRateKey("2001:db8:abcd:12::1"));
    expect(ipRateKey("::1")).toBe("0000:0000:0000:0000::/64");
    expect(ipRateKey("fe80::1%eth0")).toBe("fe80:0000:0000:0000::/64");
    expect(ipRateKey("2001:db8::")).toBe("2001:0db8:0000:0000::/64");
  });
  it("never throws on garbage", () => {
    expect(ipRateKey("not-an-ip")).toBe("not-an-ip");
    expect(ipRateKey("1:2:3")).toBe("1:2:3");
  });
});

describe("CircuitBreaker (Redis down must not add a timeout to every request)", () => {
  it("stays closed below the threshold, opens at it, then allows one probe per cooldown", () => {
    let t = 0;
    const b = new CircuitBreaker(3, 10_000, () => t);
    expect(b.allow()).toBe(true);
    expect(b.failure()).toBe(false);
    expect(b.failure()).toBe(false);
    expect(b.state).toBe("closed");
    expect(b.failure()).toBe(true);
    expect(b.state).toBe("open");
    expect(b.allow()).toBe(false);
    t = 9_999;
    expect(b.allow()).toBe(false);
    t = 10_000;
    expect(b.allow()).toBe(true); // the probe
    expect(b.allow()).toBe(false); // everyone else keeps using the fallback while the probe runs
    b.failure(); // probe failed: stay open
    t = 19_999;
    expect(b.allow()).toBe(false);
    t = 20_000;
    expect(b.allow()).toBe(true);
    b.success();
    expect(b.state).toBe("closed");
    expect(b.allow()).toBe(true);
  });
  it("a success resets the failure streak", () => {
    const b = new CircuitBreaker(2, 1000, () => 0);
    b.failure();
    b.success();
    b.failure();
    expect(b.state).toBe("closed");
  });
});

describe("RedisService.usable (breaker + readiness)", () => {
  it("is null without a client, null while not ready, and null while the breaker is open", async () => {
    expect(new RedisService(cfg()).usable()).toBeNull();
    const svc = new RedisService(cfg({ REDIS_URL: "redis://127.0.0.1:1/0", REDIS_BREAKER_FAILURES: "2" }));
    expect(svc.client?.status).toBe("wait");
    expect(svc.usable()).toBeNull(); // not connected: commands would queue until they time out
    Object.defineProperty(svc.client, "status", { value: "ready", configurable: true });
    expect(svc.usable()).toBe(svc.client);
    svc.reportFailure();
    svc.reportFailure();
    expect(svc.usable()).toBeNull(); // open
    svc.reportSuccess();
    expect(svc.usable()).toBe(svc.client);
    await svc.onApplicationShutdown();
  });
  it("uses the configured command timeout", () => {
    expect(cfg().redis).toEqual({ commandTimeoutMs: 500, breakerFailures: 3, breakerCooldownMs: 10_000 });
    expect(cfg({ REDIS_COMMAND_TIMEOUT_MS: "200" }).redis.commandTimeoutMs).toBe(200);
  });
});

describe("load shedding and handler timeout", () => {
  const mk = () => {
    const headers: Record<string, string> = {};
    const res = {
      headersSent: false,
      statusCode: 200,
      body: undefined as unknown,
      setHeader: (k: string, v: string) => void (headers[k] = v),
      status(code: number) {
        res.statusCode = code;
        return res;
      },
      json(b: unknown) {
        res.body = b;
        res.headersSent = true;
      },
      once: jest.fn(),
    };
    return { res: res as unknown as Response & { statusCode: number; body: unknown }, headers };
  };
  const req = (path: string) => ({ path, headers: {} }) as unknown as Request;

  it("answers 503 + Retry-After when the pool queue is deeper than the limit, and passes otherwise", () => {
    const pool = { waitingCount: 41 };
    const mw = loadSheddingMiddleware(pool, { queueMax: 40, retryAfterSeconds: 3, handlerTimeoutMs: 0 });
    const next = jest.fn() as unknown as NextFunction;
    const shed = mk();
    mw(req("/api/v1/products"), shed.res, next);
    expect(next).not.toHaveBeenCalled();
    expect(shed.res.statusCode).toBe(503);
    expect(shed.headers["Retry-After"]).toBe("3");
    expect(shed.res.body).toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    pool.waitingCount = 40;
    mw(req("/api/v1/products"), mk().res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });
  it("never sheds health probes or payment webhooks, and 0 turns shedding off", () => {
    expect(isProtectedPath("/health")).toBe(true);
    expect(isProtectedPath("/health/ready")).toBe(true);
    expect(isProtectedPath("/api/v1/payments/webhooks/sslcommerz")).toBe(true);
    expect(isProtectedPath("/api/v1/orders")).toBe(false);
    const next = jest.fn() as unknown as NextFunction;
    loadSheddingMiddleware({ waitingCount: 999 }, { queueMax: 40, retryAfterSeconds: 3, handlerTimeoutMs: 0 })(
      req("/health/ready"),
      mk().res,
      next,
    );
    loadSheddingMiddleware({ waitingCount: 999 }, { queueMax: 0, retryAfterSeconds: 3, handlerTimeoutMs: 0 })(
      req("/api/v1/x"),
      mk().res,
      next,
    );
    expect(next).toHaveBeenCalledTimes(2);
  });
  it("releases a hanging request with 503 after the handler timeout", () => {
    jest.useFakeTimers();
    try {
      const mw = loadSheddingMiddleware({ waitingCount: 0 }, { queueMax: 40, retryAfterSeconds: 2, handlerTimeoutMs: 1000 });
      const m = mk();
      const next = jest.fn() as unknown as NextFunction;
      mw(req("/api/v1/products"), m.res, next);
      expect(next).toHaveBeenCalled();
      jest.advanceTimersByTime(1000);
      expect(m.res.statusCode).toBe(503);
      expect(m.headers["Retry-After"]).toBe("2");
      // exports are exempt: no timer is armed
      const m2 = mk();
      mw(req("/api/v1/admin/orders/export.csv"), m2.res, next);
      jest.advanceTimersByTime(5000);
      expect(m2.res.statusCode).toBe(200);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("pool configuration", () => {
  it("maps the validated config to pg pool options incl. server-side timeouts", () => {
    const p = buildPoolConfig(
      cfg({ DB_POOL_MAX: "12", DB_POOL_TIMEOUT_MS: "2500", DB_STATEMENT_TIMEOUT_MS: "9000", DB_IDLE_IN_TRANSACTION_TIMEOUT_MS: "7000" }).db,
    );
    expect(p).toMatchObject({
      max: 12,
      connectionTimeoutMillis: 2500,
      idleTimeoutMillis: 30_000,
      statement_timeout: 9000,
      idle_in_transaction_session_timeout: 7000,
    });
  });
  it("0 disables a server-side timeout", () => {
    const p = buildPoolConfig(cfg({ DB_STATEMENT_TIMEOUT_MS: "0", DB_IDLE_IN_TRANSACTION_TIMEOUT_MS: "0" }).db);
    expect(p).not.toHaveProperty("statement_timeout");
    expect(p).not.toHaveProperty("idle_in_transaction_session_timeout");
  });
});

describe("admin image URL host allow-list", () => {
  const hosts = parseAllowedImageHosts("Cdn.Shop.example, *.images.example.org ,");
  it("always accepts uploaded media paths and refuses traversal", () => {
    expect(isAllowedImageUrl("/media/a/b.webp", [], true)).toBe(true);
    expect(isAllowedImageUrl("/media/../etc/passwd", [], true)).toBe(false);
  });
  it("accepts only listed https hosts (exact or *. wildcard, not the apex)", () => {
    expect(isAllowedImageUrl("https://cdn.shop.example/p.jpg", hosts, true)).toBe(true);
    expect(isAllowedImageUrl("https://a.images.example.org/p.jpg", hosts, true)).toBe(true);
    expect(isAllowedImageUrl("https://images.example.org/p.jpg", hosts, true)).toBe(false);
    expect(isAllowedImageUrl("https://evil.example/p.jpg", hosts, true)).toBe(false);
    expect(isAllowedImageUrl("https://cdn.shop.example.evil.test/p.jpg", hosts, true)).toBe(false);
    expect(isAllowedImageUrl("https://cdn.shop.example@evil.test/p.jpg", hosts, true)).toBe(false);
  });
  it("refuses http and other schemes", () => {
    expect(isAllowedImageUrl("http://cdn.shop.example/p.jpg", hosts, false)).toBe(false);
    expect(isAllowedImageUrl("javascript:alert(1)", hosts, false)).toBe(false);
    expect(isAllowedImageUrl("//cdn.shop.example/p.jpg", hosts, false)).toBe(false);
    expect(isAllowedImageUrl(42, hosts, false)).toBe(false);
  });
  it("empty list: any https host in development, no remote host in production", () => {
    expect(isAllowedImageUrl("https://anything.example/p.jpg", [], false)).toBe(true);
    expect(isAllowedImageUrl("https://anything.example/p.jpg", [], true)).toBe(false);
  });
});

describe("demo account guard (seeds)", () => {
  it("recognises demo/example addresses", () => {
    for (const e of ["admin@example.test", "a@example.com", "x@sub.example.com", "owner@shop.test", "demo-admin@shop.com", "a@b.invalid"]) {
      expect(isDemoAccountEmail(e)).toBe(true);
    }
    for (const e of ["owner@kroybela.com", "rahim@gmail.com", "nope"]) expect(isDemoAccountEmail(e)).toBe(false);
  });
  it("refuses demo accounts only when NODE_ENV=production", () => {
    expect(() => assertSeedableAccount("admin@example.test", "production")).toThrow(/refusing to create demo/);
    expect(assertSeedableAccount("Admin@Example.test", "development")).toBe("admin@example.test");
    expect(assertSeedableAccount("owner@kroybela.com", "production")).toBe("owner@kroybela.com");
  });
});

describe("tokens are not kept in the database", () => {
  it("a stored order response never contains the guest access token", () => {
    const stored = stripGuestToken({ orderNumber: "KB-1", accessToken: "secret-token", total: 5 }) as Record<string, unknown>;
    expect(JSON.stringify(stored)).not.toContain("secret-token");
    expect(stored).toMatchObject({ orderNumber: "KB-1", total: 5, accessTokenRedacted: true });
    expect(stripGuestToken({ orderNumber: "KB-2" })).toEqual({ orderNumber: "KB-2" });
  });
  it("redacted mail keeps the recipient-facing fields but drops links and tokens", () => {
    const r = redactedMailFields({ fullName: "Rahim", verifyUrl: "https://x/verify?token=abc", resetToken: "abc", expiresInHours: 24 });
    expect(r.bodyText).toBe(REDACTED_BODY);
    expect(r.bodyHtml).toBeNull();
    expect(JSON.stringify(r)).not.toContain("abc");
    expect(r.data).toMatchObject({ fullName: "Rahim", expiresInHours: 24, redacted: true });
    expect(TOKEN_MAIL_TEMPLATES).toEqual(expect.arrayContaining(["verify-email", "password-reset", "newsletter-confirm"]));
  });
});
