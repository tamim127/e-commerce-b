import { IsIn, IsString } from "class-validator";
import { buildAppConfig, CoreEnv, isValidTrustProxy, parseTrustProxy, unsafeProductionProblems } from "./app.config";
import { EnvValidationError, validateEnv } from "./validate-env";

const base = { DATABASE_URL: "postgresql://u:p@localhost:5432/db" };
/** A production environment that passes the fail-fast safety checks. */
const safeProd = {
  NODE_ENV: "production",
  REDIS_URL: "redis://cache:6379/0",
  TRUST_PROXY: "1",
  APP_URL: "https://shop.example.com",
  WEB_ORIGIN: "https://shop.example.com",
};

describe("app config", () => {
  it("applies defaults", () => {
    const c = buildAppConfig(base);
    expect(c).toMatchObject({
      nodeEnv: "development",
      port: 4000,
      webOrigins: ["http://localhost:3000"],
      cookieSecure: false,
      swaggerEnabled: true,
      mailTransport: "outbox",
      trustProxy: false,
      throttle: { enabled: true, global: { limit: 120, ttlMs: 60000 }, auth: { limit: 5, ttlMs: 60000 } },
    });
  });

  it("derives production defaults", () => {
    const c = buildAppConfig({ ...base, ...safeProd });
    expect(c.cookieSecure).toBe(true);
    expect(c.swaggerEnabled).toBe(false);
    expect(c.logPretty).toBe(false);
  });

  it("parses strings", () => {
    const c = buildAppConfig({
      ...base,
      PORT: "4101",
      COOKIE_SECURE: "true",
      WEB_ORIGIN: "http://a.test, https://b.test",
      TRUST_PROXY: "1",
      APP_URL: "https://x.test/",
    });
    expect(c.port).toBe(4101);
    expect(c.cookieSecure).toBe(true);
    expect(c.webOrigins).toEqual(["http://a.test", "https://b.test"]);
    expect(c.trustProxy).toBe(1);
    expect(c.appUrl).toBe("https://x.test");
  });

  it("treats empty strings as unset", () => {
    expect(buildAppConfig({ ...base, PORT: "" }).port).toBe(4000);
  });

  it("fails fast listing every problem", () => {
    try {
      buildAppConfig({ PORT: "abc", NODE_ENV: "staging", WEB_ORIGIN: "not a url" });
      throw new Error("expected throw");
    } catch (e) {
      expect(e).toBeInstanceOf(EnvValidationError);
      const msg = (e as Error).message;
      expect(msg).toContain("DATABASE_URL");
      expect(msg).toContain("PORT");
      expect(msg).toContain("NODE_ENV");
      expect(msg).toContain("WEB_ORIGIN");
    }
  });

  it("parseTrustProxy", () => {
    expect(parseTrustProxy("true")).toBe(true);
    expect(parseTrustProxy("false")).toBe(false);
    expect(parseTrustProxy("2")).toBe(2);
    expect(parseTrustProxy("10.0.0.0/8")).toBe("10.0.0.0/8");
    expect(parseTrustProxy(" loopback , 172.16.0.0/12 ")).toBe("loopback,172.16.0.0/12");
  });

  it("validates TRUST_PROXY (FS-101)", () => {
    for (const ok of ["false", "true", "0", "1", "10", "loopback", "uniquelocal,::1", "10.0.0.0/8, 192.168.1.5", "fd00::/8"]) {
      expect(isValidTrustProxy(ok)).toBe(true);
    }
    for (const bad of ["yes", "11", "10.0.0.0/33", "300.1.1.1", "1.2.3.4/8/1", "loopback,", "local", "::1/129"]) {
      expect(isValidTrustProxy(bad)).toBe(false);
    }
    expect(() => buildAppConfig({ ...base, TRUST_PROXY: "10.0.0.0/33" })).toThrow(/TRUST_PROXY/);
    const prod = { ...base, ...safeProd };
    expect(() => buildAppConfig({ ...prod, TRUST_PROXY: "true" })).toThrow(/TRUST_PROXY/);
    expect(buildAppConfig({ ...prod, TRUST_PROXY: "1" }).trustProxy).toBe(1);
  });

  it("production boots with no optional keys (SMTP, SSLCommerz, courier, SMS, bKash, Nagad)", () => {
    const prod = { ...base, ...safeProd, COOKIE_SECURE: "true" };
    const c = buildAppConfig(prod);
    expect(c.isProduction).toBe(true);
    // No SMTP_HOST: mail falls back to the outbox (see mail.transport.ts), so nothing is sent and the API starts.
    expect(c.mailTransport).toBe("outbox");
  });

  it("INTERNAL_API_SECRET: off by default, >= 32 chars when set (D15)", () => {
    expect(buildAppConfig(base).throttle.internal).toEqual({ secret: undefined, limit: 3000 });
    expect(buildAppConfig({ ...base, INTERNAL_API_SECRET: "" }).throttle.internal.secret).toBeUndefined();
    expect(() => buildAppConfig({ ...base, INTERNAL_API_SECRET: "short" })).toThrow(/INTERNAL_API_SECRET/);
    expect(() => buildAppConfig({ ...base, INTERNAL_API_SECRET: `${"a".repeat(20)} ${"b".repeat(20)}` })).toThrow(/INTERNAL_API_SECRET/);
    const long = "k".repeat(32);
    expect(buildAppConfig({ ...base, INTERNAL_API_SECRET: long, THROTTLE_INTERNAL_LIMIT: "50" }).throttle.internal).toEqual({
      secret: long,
      limit: 50,
    });
  });

  it("validateEnv works for module env classes", () => {
    class ModEnv {
      @IsIn(["a", "b"]) MODE: string = "a";
      @IsString() REQUIRED!: string;
    }
    expect(validateEnv(ModEnv, { REQUIRED: "x" }).MODE).toBe("a");
    expect(() => validateEnv(ModEnv, {}, "mod")).toThrow(/mod.*REQUIRED/s);
  });
});

describe("HTTP server timeouts (FS-003)", () => {
  const base = { DATABASE_URL: "postgresql://u:p@localhost:5432/db" };
  it("defaults to 65 s keep-alive / 66 s headers and requires headers > keep-alive", () => {
    expect(buildAppConfig(base).http).toMatchObject({ keepAliveTimeoutMs: 65_000, headersTimeoutMs: 66_000 });
    expect(buildAppConfig({ ...base, HTTP_KEEP_ALIVE_TIMEOUT_MS: "90000", HTTP_HEADERS_TIMEOUT_MS: "91000" }).http).toMatchObject({
      keepAliveTimeoutMs: 90_000,
      headersTimeoutMs: 91_000,
    });
    expect(() => buildAppConfig({ ...base, HTTP_KEEP_ALIVE_TIMEOUT_MS: "70000" })).toThrow(/HTTP_HEADERS_TIMEOUT_MS/);
    expect(() => buildAppConfig({ ...base, HTTP_KEEP_ALIVE_TIMEOUT_MS: "500" })).toThrow(/HTTP_KEEP_ALIVE_TIMEOUT_MS/);
  });
});

describe("production fail-fast (unsafe values are refused, not just warned about)", () => {
  const base = { DATABASE_URL: "postgresql://u:p@localhost:5432/db" };
  const ok = { NODE_ENV: "production", REDIS_URL: "redis://cache:6379/0", TRUST_PROXY: "1", APP_URL: "https://shop.example.com" };

  it("accepts a safe production environment", () => {
    expect(unsafeProductionProblems(validateEnv(CoreEnv, { ...base, ...ok }), { ...base, ...ok })).toEqual([]);
    expect(buildAppConfig({ ...base, ...ok }).isProduction).toBe(true);
  });

  it.each([
    [{ TRUST_PROXY: "false" }, /TRUST_PROXY/],
    [{ COOKIE_SECURE: "false" }, /COOKIE_SECURE/],
    [{ SWAGGER_ENABLED: "true" }, /SWAGGER_ENABLED/],
    [{ THROTTLE_ENABLED: "false" }, /THROTTLE_ENABLED/],
    [{ RATE_LIMIT_ENABLED: "false" }, /THROTTLE_ENABLED/],
    [{ PAYMENT_SANDBOX_ENABLED: "true" }, /PAYMENT_SANDBOX_ENABLED/],
    [{ APP_URL: "http://localhost:3000" }, /APP_URL/],
    [{ APP_URL: "http://127.0.0.1:3390" }, /APP_URL/],
  ])("refuses to boot in production with %j", (bad, pattern) => {
    expect(() => buildAppConfig({ ...base, ...ok, ...bad })).toThrow(pattern);
  });

  it("lists every problem at once", () => {
    try {
      buildAppConfig({
        ...base,
        NODE_ENV: "production",
        REDIS_URL: "redis://cache:6379/0",
        SWAGGER_ENABLED: "true",
        COOKIE_SECURE: "false",
      });
      throw new Error("expected throw");
    } catch (e) {
      const msg = (e as Error).message;
      for (const key of ["TRUST_PROXY", "COOKIE_SECURE", "SWAGGER_ENABLED", "APP_URL"]) expect(msg).toContain(key);
    }
  });

  it("only an explicit ALLOW_UNSAFE_PRODUCTION_CONFIG=true lets unsafe values through, and the config says so", () => {
    const c = buildAppConfig({
      ...base,
      NODE_ENV: "production",
      REDIS_URL: "redis://cache:6379/0",
      ALLOW_UNSAFE_PRODUCTION_CONFIG: "true",
    });
    expect(c.allowUnsafeProductionConfig).toBe(true);
    expect(buildAppConfig({ ...base, ...ok }).allowUnsafeProductionConfig).toBe(false);
  });

  it("is not enforced outside production", () => {
    expect(() => buildAppConfig({ ...base, TRUST_PROXY: "false", SWAGGER_ENABLED: "true", COOKIE_SECURE: "false" })).not.toThrow();
  });
});

describe("database pool settings (H3)", () => {
  const base = { DATABASE_URL: "postgresql://u:p@localhost:5432/db" };

  it("defaults: 30 connections, 3 s wait, 15 s statement timeout, shed above 120 queued", () => {
    expect(buildAppConfig(base).db).toMatchObject({
      max: 30,
      connectionTimeoutMs: 3000,
      statementTimeoutMs: 15_000,
      idleTimeoutMs: 30_000,
      maxParallelWorkersPerGather: 0,
      queueMax: 120,
      connectionString: base.DATABASE_URL,
    });
  });

  it("reads Prisma-style connection_limit and pool_timeout (seconds) from DATABASE_URL and strips them", () => {
    const db = buildAppConfig({ DATABASE_URL: "postgresql://u:p@h:5432/db?schema=public&connection_limit=7&pool_timeout=9" }).db;
    expect(db.max).toBe(7);
    expect(db.connectionTimeoutMs).toBe(9000);
    expect(db.connectionString).not.toMatch(/connection_limit|pool_timeout/);
    expect(db.connectionString).toContain("schema=public");
  });

  it("explicit DB_* variables win over the URL", () => {
    const db = buildAppConfig({
      DATABASE_URL: `${base.DATABASE_URL}?connection_limit=7`,
      DB_POOL_MAX: "30",
      DB_POOL_TIMEOUT_MS: "1500",
    }).db;
    expect(db.max).toBe(30);
    expect(db.connectionTimeoutMs).toBe(1500);
  });

  it("rejects nonsense values", () => {
    expect(() => buildAppConfig({ ...base, DB_POOL_MAX: "0" })).toThrow(/DB_POOL_MAX/);
    expect(() => buildAppConfig({ ...base, DB_STATEMENT_TIMEOUT_MS: "-1" })).toThrow(/DB_STATEMENT_TIMEOUT_MS/);
  });
});
