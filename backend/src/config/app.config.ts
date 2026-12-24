import { registerAs, type ConfigType } from "@nestjs/config";
import { isIP } from "node:net";
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUrl, Matches, Max, Min, ValidateBy } from "class-validator";
import { EnvBoolean, EnvInt, EnvList } from "./env.transforms";
import { EnvValidationError, validateEnv } from "./validate-env";

export const NODE_ENVS = ["development", "test", "production"] as const;
export const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;
export const MAIL_TRANSPORTS = ["outbox", "smtp"] as const;

/**
 * Core environment variables (Agent 01). Every key is documented in backend/.env.example.
 * Modules add their own keys with `defineModuleConfig()` (see ./define-module-config.ts), not here.
 */
export class CoreEnv {
  @IsIn(NODE_ENVS)
  NODE_ENV: (typeof NODE_ENVS)[number] = "development";

  @EnvInt()
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 4000;

  @Matches(/^postgres(ql)?:\/\/.+/, { message: "DATABASE_URL must be a postgresql:// connection string" })
  DATABASE_URL!: string;

  /** Browser origin(s) of the Next app, comma separated. Used for CORS and the Origin check (A03). */
  @EnvList()
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ["http", "https"] }, { each: true })
  WEB_ORIGIN: string[] = ["http://localhost:3000"];

  /** Public base URL of the storefront, used to build links in emails (verify, reset, order). */
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ["http", "https"] })
  APP_URL: string = "http://localhost:3000";

  /** Defaults to true when NODE_ENV=production, false otherwise. */
  @IsOptional()
  @EnvBoolean()
  @IsBoolean()
  COOKIE_SECURE?: boolean;

  @IsIn(LOG_LEVELS)
  LOG_LEVEL: (typeof LOG_LEVELS)[number] = "info";

  /** Pretty, human-readable logs (development only; requires pino-pretty, a dev dependency). */
  @EnvBoolean()
  @IsBoolean()
  LOG_PRETTY: boolean = false;

  @IsIn(MAIL_TRANSPORTS)
  MAIL_TRANSPORT: (typeof MAIL_TRANSPORTS)[number] = "outbox";

  /**
   * Express "trust proxy" (FS-101, DECISION_LOG D14): false | true | hop count | comma separated IPs/CIDRs/presets
   * (loopback, linklocal, uniquelocal). `req.ip` (rate limits, audit, sessions) is derived from it.
   * Production behind TLS proxy -> Next -> API: `1`. `true` is rejected in production (it trusts a forged XFF).
   */
  @IsString()
  @ValidateBy({
    name: "trustProxy",
    validator: {
      validate: (v: unknown) => typeof v === "string" && isValidTrustProxy(v),
      defaultMessage: () =>
        "TRUST_PROXY must be false, true, a hop count (0-10), or a comma separated list of IPs/CIDRs/loopback/linklocal/uniquelocal",
    },
  })
  TRUST_PROXY: string = "false";

  /**
   * Redis for shared rate-limit counters (D11). Required when NODE_ENV=production; optional otherwise (without it
   * the API logs a warning and keeps counters in memory, which is only correct for a single instance).
   */
  @IsOptional()
  @Matches(/^rediss?:\/\/.+/, { message: "REDIS_URL must be a redis:// or rediss:// URL" })
  REDIS_URL?: string;

  /** Prefix for rate-limit keys in Redis (lets several environments share one Redis; tests use a random one). */
  @Matches(/^[A-Za-z0-9:_-]{1,64}$/, { message: "THROTTLE_KEY_PREFIX must be 1-64 chars of A-Z a-z 0-9 : _ -" })
  THROTTLE_KEY_PREFIX: string = "kb:throttle:";

  /**
   * Shared secret the Next SERVER sends in `X-Internal-Caller` on cached public catalogue GETs that carry no client IP
   * (FS-101 follow-up, DECISION_LOG D15). Empty = feature off. >= 32 chars, no whitespace. Never NEXT_PUBLIC_*.
   */
  @IsOptional()
  @IsString()
  @Matches(/^\S{32,256}$/, { message: "INTERNAL_API_SECRET must be 32-256 characters without whitespace" })
  INTERNAL_API_SECRET?: string;

  /** Limit per THROTTLE_GLOBAL_TTL_MS for the shared internal-caller bucket (all Next servers together). */
  @EnvInt()
  @IsInt()
  @Min(1)
  THROTTLE_INTERNAL_LIMIT: number = 3000;

  /**
   * HTTP keep-alive idle timeout of the API server (FS-003). Must be LONGER than the idle-socket timeout of every
   * proxy in front (Next rewrite proxy, load balancer), otherwise the API closes a socket the proxy is reusing
   * and the proxy answers 500 (ECONNRESET). Node's default is 5000.
   */
  @EnvInt()
  @IsInt()
  @Min(1000)
  @Max(600_000)
  HTTP_KEEP_ALIVE_TIMEOUT_MS: number = 65_000;

  /** Must be greater than HTTP_KEEP_ALIVE_TIMEOUT_MS (Node requirement for keep-alive to work as configured). */
  @EnvInt()
  @IsInt()
  @Min(1000)
  @Max(601_000)
  HTTP_HEADERS_TIMEOUT_MS: number = 66_000;

  /** Swagger UI at /api/docs. Defaults to on outside production. */
  @IsOptional()
  @EnvBoolean()
  @IsBoolean()
  SWAGGER_ENABLED?: boolean;

  /** Kill switch for throttling. Default true; only set false in isolated test runs that need it. */
  @IsOptional()
  @EnvBoolean()
  @IsBoolean()
  THROTTLE_ENABLED?: boolean;

  /**
   * Short-TTL in-process cache for the public catalogue/content GETs (PublicCacheService). Default on; off when NODE_ENV=test so
   * suites that write rows straight to the database and then read them through the API see them at once.
   */
  @IsOptional()
  @EnvBoolean()
  @IsBoolean()
  PUBLIC_CACHE_ENABLED?: boolean;

  /** Deprecated alias of THROTTLE_ENABLED (kept because early module code reads it). */
  @IsOptional()
  @EnvBoolean()
  @IsBoolean()
  RATE_LIMIT_ENABLED?: boolean;

  /** Global default limit per IP (requests per THROTTLE_GLOBAL_TTL_MS). */
  @EnvInt()
  @IsInt()
  @Min(1)
  THROTTLE_GLOBAL_LIMIT: number = 120;

  @EnvInt()
  @IsInt()
  @Min(1000)
  THROTTLE_GLOBAL_TTL_MS: number = 60_000;

  /** Auth endpoints (login, register, password reset) limit, read by A03 via `AppConfig.throttle.auth`. */
  @EnvInt()
  @IsInt()
  @Min(1)
  THROTTLE_AUTH_LIMIT: number = 5;

  @EnvInt()
  @IsInt()
  @Min(1000)
  THROTTLE_AUTH_TTL_MS: number = 60_000;

  // ───────── Capacity: database pool, load shedding, request timeouts ─────────

  /** pg pool size per API instance (falls back to `connection_limit` in DATABASE_URL, then 30; Postgres allows 100: 30 + migrate/bootstrap + backup + admin sessions leaves ample headroom). */
  @IsOptional()
  @EnvInt()
  @IsInt()
  @Min(1)
  @Max(500)
  DB_POOL_MAX?: number;

  /** Max wait for a free pool connection before the query fails (falls back to `pool_timeout` seconds in DATABASE_URL, then 3000). */
  @IsOptional()
  @EnvInt()
  @IsInt()
  @Min(100)
  @Max(120_000)
  DB_POOL_TIMEOUT_MS?: number;

  /** Idle pool connections are closed after this long. */
  @EnvInt()
  @IsInt()
  @Min(1000)
  DB_IDLE_TIMEOUT_MS: number = 30_000;

  /** Server-side `statement_timeout` for every API connection (0 = none). Long exports must page. */
  @EnvInt()
  @IsInt()
  @Min(0)
  DB_STATEMENT_TIMEOUT_MS: number = 15_000;

  /** Server-side `idle_in_transaction_session_timeout` (0 = none). */
  @EnvInt()
  @IsInt()
  @Min(0)
  DB_IDLE_IN_TRANSACTION_TIMEOUT_MS: number = 30_000;

  /**
   * Parallel query workers per query for every API connection (session option). 0 = off. A storefront query is a few
   * milliseconds; Gather/worker start-up cost more than it saves (measured 3 to 6 times slower on a 25k-product search) and,
   * under many concurrent requests on a 2-CPU database container, parallel workers only compete with each other.
   */
  @EnvInt()
  @IsInt()
  @Min(0)
  @Max(8)
  DB_MAX_PARALLEL_WORKERS_PER_GATHER: number = 0;

  /** Load shedding: with more than this many requests waiting for a pool connection, new API requests get 503 + Retry-After (0 = off). */
  @EnvInt()
  @IsInt()
  @Min(0)
  DB_POOL_QUEUE_MAX: number = 120;

  /** `Retry-After` seconds sent with the load-shedding 503. */
  @EnvInt()
  @IsInt()
  @Min(1)
  @Max(300)
  LOAD_SHED_RETRY_AFTER_S: number = 3;

  /** A request still being handled after this long is answered 503 REQUEST_TIMEOUT (0 = off). Export and upload paths are exempt. */
  @EnvInt()
  @IsInt()
  @Min(0)
  HTTP_HANDLER_TIMEOUT_MS: number = 30_000;

  /** Node `server.requestTimeout`: max time to RECEIVE a whole request (slow-loris guard). Must exceed HTTP_HEADERS_TIMEOUT_MS. */
  @EnvInt()
  @IsInt()
  @Min(1000)
  @Max(900_000)
  HTTP_REQUEST_RECEIVE_TIMEOUT_MS: number = 120_000;

  // ───────── Redis resilience ─────────

  /** Per-command Redis timeout. With the circuit breaker this caps the latency added while Redis is down. */
  @EnvInt()
  @IsInt()
  @Min(50)
  @Max(5000)
  REDIS_COMMAND_TIMEOUT_MS: number = 500;

  /** Consecutive Redis failures that open the circuit breaker (requests then use the in-memory fallback without waiting). */
  @EnvInt()
  @IsInt()
  @Min(1)
  REDIS_BREAKER_FAILURES: number = 3;

  /** How long the breaker stays open before one probe may try Redis again. */
  @EnvInt()
  @IsInt()
  @Min(500)
  REDIS_BREAKER_COOLDOWN_MS: number = 10_000;

  // ───────── Per-route limits (per IP; IPv6 per /64) ─────────

  /** POST /orders per IP per window (order spam, H2). Per-phone and per-email caps are stricter (orders config). */
  @EnvInt()
  @IsInt()
  @Min(1)
  THROTTLE_ORDER_LIMIT: number = 10;

  @EnvInt()
  @IsInt()
  @Min(1000)
  THROTTLE_ORDER_TTL_MS: number = 600_000;

  /** POST /cart/coupon per IP per window (coupon guessing, M8). */
  @EnvInt()
  @IsInt()
  @Min(1)
  THROTTLE_COUPON_LIMIT: number = 10;

  @EnvInt()
  @IsInt()
  @Min(1000)
  THROTTLE_COUPON_TTL_MS: number = 600_000;

  /** POST /cart/items per IP per window. */
  @EnvInt()
  @IsInt()
  @Min(1)
  THROTTLE_CART_ADD_LIMIT: number = 60;

  @EnvInt()
  @IsInt()
  @Min(1000)
  THROTTLE_CART_ADD_TTL_MS: number = 60_000;

  /** New cookie-less guest carts one IP (IPv6: one /64) may create per window. */
  @EnvInt()
  @IsInt()
  @Min(1)
  THROTTLE_CART_CREATE_LIMIT: number = 120;

  @EnvInt()
  @IsInt()
  @Min(1000)
  THROTTLE_CART_CREATE_TTL_MS: number = 3_600_000;

  // ───────── Production safety and background jobs ─────────

  /** Explicit, logged opt-out of the production fail-fast checks (see `unsafeProductionProblems`). Never for a real launch. */
  @IsOptional()
  @EnvBoolean()
  @IsBoolean()
  ALLOW_UNSAFE_PRODUCTION_CONFIG?: boolean;

  /** Background jobs (expire unpaid orders, COD auto-cancel, retention purge). Default: on, except NODE_ENV=test. */
  @IsOptional()
  @EnvBoolean()
  @IsBoolean()
  JOBS_ENABLED?: boolean;

  /** Retention (days) of rows nobody needs after this long; see engineering/contracts/ops-retention.md. */
  @EnvInt()
  @IsInt()
  @Min(1)
  RETENTION_EXPIRED_TOKENS_DAYS: number = 7;

  @EnvInt()
  @IsInt()
  @Min(1)
  RETENTION_IDEMPOTENCY_HOURS: number = 48;

  @EnvInt()
  @IsInt()
  @Min(1)
  RETENTION_GUEST_CARTS_DAYS: number = 30;

  @EnvInt()
  @IsInt()
  @Min(1)
  RETENTION_EMAIL_OUTBOX_DAYS: number = 30;

  /** Mails that carry one-time links keep their body only this long (then it is replaced by a placeholder). */
  @EnvInt()
  @IsInt()
  @Min(1)
  RETENTION_TOKEN_MAIL_HOURS: number = 48;
}

export const TRUST_PROXY_PRESETS = ["loopback", "linklocal", "uniquelocal"] as const;

function isTrustProxyToken(token: string): boolean {
  if ((TRUST_PROXY_PRESETS as readonly string[]).includes(token)) return true;
  const [addr, prefix, ...rest] = token.split("/");
  const family = isIP(addr);
  if (!family || rest.length) return false;
  if (prefix === undefined) return true;
  return /^\d{1,3}$/.test(prefix) && Number(prefix) <= (family === 4 ? 32 : 128);
}

/** True for every value `parseTrustProxy` accepts (checked at boot, so Express never throws on a bad list). */
export function isValidTrustProxy(value: string): boolean {
  const v = value.trim();
  if (v === "false" || v === "true") return true;
  if (/^\d+$/.test(v)) return Number(v) <= 10;
  return v.split(",").every((t) => t.trim() !== "" && isTrustProxyToken(t.trim()));
}

export function parseTrustProxy(value: string): boolean | number | string {
  const v = value.trim();
  if (v === "false") return false;
  if (v === "true") return true;
  if (/^\d+$/.test(v)) return Number(v);
  return v
    .split(",")
    .map((t) => t.trim())
    .join(",");
}

/**
 * Pool size and wait time: explicit DB_* env wins, then Prisma-style `connection_limit` / `pool_timeout` (seconds) in
 * DATABASE_URL, then the defaults (20 connections, 3 s). `connectionString` is returned WITHOUT those two parameters
 * (pg would pass unknown parameters to the server).
 */
export function resolvePoolSettings(e: Pick<CoreEnv, "DATABASE_URL" | "DB_POOL_MAX" | "DB_POOL_TIMEOUT_MS">): {
  connectionString: string;
  max: number;
  connectionTimeoutMs: number;
} {
  let max: number | undefined;
  let timeoutMs: number | undefined;
  let connectionString = e.DATABASE_URL;
  try {
    const url = new URL(e.DATABASE_URL);
    const limit = url.searchParams.get("connection_limit");
    const wait = url.searchParams.get("pool_timeout");
    if (limit && /^\d+$/.test(limit) && Number(limit) >= 1) max = Number(limit);
    if (wait && /^\d+$/.test(wait) && Number(wait) >= 1) timeoutMs = Number(wait) * 1000;
    if (url.searchParams.has("connection_limit") || url.searchParams.has("pool_timeout")) {
      url.searchParams.delete("connection_limit");
      url.searchParams.delete("pool_timeout");
      connectionString = url.toString();
    }
  } catch {
    // DATABASE_URL shape is validated elsewhere; keep it untouched.
  }
  return { connectionString, max: e.DB_POOL_MAX ?? max ?? 30, connectionTimeoutMs: e.DB_POOL_TIMEOUT_MS ?? timeoutMs ?? 3000 };
}

/**
 * Values that must never reach a real production deployment. Returned as messages; buildAppConfig throws with all of
 * them (fail fast) unless ALLOW_UNSAFE_PRODUCTION_CONFIG=true. Exported for tests.
 */
export function unsafeProductionProblems(e: Partial<CoreEnv>, env: Record<string, unknown> = {}): string[] {
  const problems: string[] = [];
  if ((e.TRUST_PROXY ?? "false").trim() === "false") {
    problems.push(
      "TRUST_PROXY: `false` in production puts every client behind one rate-limit bucket (and hides the real IP); use 1 behind TLS proxy -> Next -> API (D14)",
    );
  }
  if (e.COOKIE_SECURE === false) problems.push("COOKIE_SECURE: must not be false in production (session cookies would travel over http)");
  if (e.SWAGGER_ENABLED === true) problems.push("SWAGGER_ENABLED: the API explorer must not be public in production");
  if ((e.THROTTLE_ENABLED ?? e.RATE_LIMIT_ENABLED) === false)
    problems.push("THROTTLE_ENABLED: rate limiting must not be disabled in production");
  const sandbox = String(env.PAYMENT_SANDBOX_ENABLED ?? "")
    .trim()
    .toLowerCase();
  if (["true", "1", "yes", "on"].includes(sandbox))
    problems.push("PAYMENT_SANDBOX_ENABLED: the simulated payment gateway must not be enabled in production");
  try {
    const host = new URL(e.APP_URL ?? "").hostname;
    if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]" || host.endsWith(".localhost")) {
      problems.push("APP_URL: points at localhost; emailed reset/verify links would be unusable. Set the public storefront URL");
    }
  } catch {
    problems.push("APP_URL: not a valid URL");
  }
  return problems;
}

export function buildAppConfig(env: Record<string, unknown>) {
  const e = validateEnv(CoreEnv, env, "core");
  const isProduction = e.NODE_ENV === "production";
  if (isProduction && !e.REDIS_URL) {
    throw new EnvValidationError("core", ["REDIS_URL: REDIS_URL is required when NODE_ENV=production (shared rate limits, D11)"]);
  }
  if (isProduction && e.TRUST_PROXY.trim() === "true") {
    throw new EnvValidationError("core", [
      "TRUST_PROXY: `true` is not allowed when NODE_ENV=production (clients could forge X-Forwarded-For); use a hop count, e.g. 1 (D14)",
    ]);
  }
  if (e.HTTP_HEADERS_TIMEOUT_MS <= e.HTTP_KEEP_ALIVE_TIMEOUT_MS) {
    throw new EnvValidationError("core", ["HTTP_HEADERS_TIMEOUT_MS: must be greater than HTTP_KEEP_ALIVE_TIMEOUT_MS (FS-003)"]);
  }
  const allowUnsafe = e.ALLOW_UNSAFE_PRODUCTION_CONFIG === true;
  if (isProduction) {
    const problems = unsafeProductionProblems(e, env);
    if (problems.length && !allowUnsafe) {
      throw new EnvValidationError("core", [
        ...problems,
        "Fix the values above. Only for a deliberate, temporary exception set ALLOW_UNSAFE_PRODUCTION_CONFIG=true (it is logged at boot).",
      ]);
    }
  }
  const pool = resolvePoolSettings(e);
  return {
    nodeEnv: e.NODE_ENV,
    isProduction,
    isTest: e.NODE_ENV === "test",
    port: e.PORT,
    databaseUrl: e.DATABASE_URL,
    webOrigins: e.WEB_ORIGIN,
    appUrl: e.APP_URL.replace(/\/+$/, ""),
    cookieSecure: e.COOKIE_SECURE ?? isProduction,
    logLevel: e.LOG_LEVEL,
    logPretty: e.LOG_PRETTY && !isProduction,
    mailTransport: e.MAIL_TRANSPORT,
    trustProxy: parseTrustProxy(e.TRUST_PROXY),
    swaggerEnabled: e.SWAGGER_ENABLED ?? !isProduction,
    /** API server socket timeouts (FS-003): keep-alive longer than any proxy idle timeout. */
    http: {
      keepAliveTimeoutMs: e.HTTP_KEEP_ALIVE_TIMEOUT_MS,
      headersTimeoutMs: e.HTTP_HEADERS_TIMEOUT_MS,
      // Node needs requestTimeout > headersTimeout; raise it instead of refusing to boot.
      requestReceiveTimeoutMs: Math.max(e.HTTP_REQUEST_RECEIVE_TIMEOUT_MS, e.HTTP_HEADERS_TIMEOUT_MS + 1000),
      handlerTimeoutMs: e.HTTP_HANDLER_TIMEOUT_MS,
    },
    /** Database pool, server-side timeouts and load shedding (H3). */
    db: {
      ...pool,
      idleTimeoutMs: e.DB_IDLE_TIMEOUT_MS,
      statementTimeoutMs: e.DB_STATEMENT_TIMEOUT_MS,
      idleInTransactionTimeoutMs: e.DB_IDLE_IN_TRANSACTION_TIMEOUT_MS,
      maxParallelWorkersPerGather: e.DB_MAX_PARALLEL_WORKERS_PER_GATHER,
      queueMax: e.DB_POOL_QUEUE_MAX,
      retryAfterSeconds: e.LOAD_SHED_RETRY_AFTER_S,
    },
    redis: {
      commandTimeoutMs: e.REDIS_COMMAND_TIMEOUT_MS,
      breakerFailures: e.REDIS_BREAKER_FAILURES,
      breakerCooldownMs: e.REDIS_BREAKER_COOLDOWN_MS,
    },
    allowUnsafeProductionConfig: allowUnsafe,
    jobsEnabled: e.JOBS_ENABLED ?? e.NODE_ENV !== "test",
    retention: {
      expiredTokensDays: e.RETENTION_EXPIRED_TOKENS_DAYS,
      idempotencyHours: e.RETENTION_IDEMPOTENCY_HOURS,
      guestCartsDays: e.RETENTION_GUEST_CARTS_DAYS,
      emailOutboxDays: e.RETENTION_EMAIL_OUTBOX_DAYS,
      tokenMailHours: e.RETENTION_TOKEN_MAIL_HOURS,
    },
    publicCacheEnabled: e.PUBLIC_CACHE_ENABLED ?? e.NODE_ENV !== "test",
    /** Undefined = Redis disabled (in-memory fallback, dev/test only). */
    redisUrl: e.REDIS_URL,
    /** @deprecated use `throttle` (kept for modules written against the first config version). */
    rateLimit: {
      enabled: e.THROTTLE_ENABLED ?? e.RATE_LIMIT_ENABLED ?? true,
      ttlMs: e.THROTTLE_GLOBAL_TTL_MS,
      defaultLimit: e.THROTTLE_GLOBAL_LIMIT,
    },
    throttle: {
      enabled: e.THROTTLE_ENABLED ?? e.RATE_LIMIT_ENABLED ?? true,
      global: { limit: e.THROTTLE_GLOBAL_LIMIT, ttlMs: e.THROTTLE_GLOBAL_TTL_MS },
      auth: { limit: e.THROTTLE_AUTH_LIMIT, ttlMs: e.THROTTLE_AUTH_TTL_MS },
      order: { limit: e.THROTTLE_ORDER_LIMIT, ttlMs: e.THROTTLE_ORDER_TTL_MS },
      coupon: { limit: e.THROTTLE_COUPON_LIMIT, ttlMs: e.THROTTLE_COUPON_TTL_MS },
      cartAdd: { limit: e.THROTTLE_CART_ADD_LIMIT, ttlMs: e.THROTTLE_CART_ADD_TTL_MS },
      cartCreate: { limit: e.THROTTLE_CART_CREATE_LIMIT, ttlMs: e.THROTTLE_CART_CREATE_TTL_MS },
      keyPrefix: e.THROTTLE_KEY_PREFIX,
      /** Internal caller (Next server, cached catalogue GETs; D15). `secret` undefined = disabled. */
      internal: { secret: e.INTERNAL_API_SECRET, limit: e.THROTTLE_INTERNAL_LIMIT },
    },
  };
}

/** Inject with `@Inject(appConfig.KEY) private readonly app: AppConfig`. */
export const appConfig = registerAs("app", () => buildAppConfig(process.env));
export type AppConfig = ConfigType<typeof appConfig>;
