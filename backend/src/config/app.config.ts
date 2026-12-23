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
    http: { keepAliveTimeoutMs: e.HTTP_KEEP_ALIVE_TIMEOUT_MS, headersTimeoutMs: e.HTTP_HEADERS_TIMEOUT_MS },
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
      keyPrefix: e.THROTTLE_KEY_PREFIX,
      /** Internal caller (Next server, cached catalogue GETs; D15). `secret` undefined = disabled. */
      internal: { secret: e.INTERNAL_API_SECRET, limit: e.THROTTLE_INTERNAL_LIMIT },
    },
  };
}

/** Inject with `@Inject(appConfig.KEY) private readonly app: AppConfig`. */
export const appConfig = registerAs("app", () => buildAppConfig(process.env));
export type AppConfig = ConfigType<typeof appConfig>;
