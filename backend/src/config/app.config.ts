import { registerAs, type ConfigType } from "@nestjs/config";
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUrl, Matches, Max, Min } from "class-validator";
import { EnvBoolean, EnvInt, EnvList } from "./env.transforms";
import { validateEnv } from "./validate-env";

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

  /** Express "trust proxy": false | true | hop count | comma separated IPs/CIDRs. */
  @IsString()
  @Matches(/^(false|true|\d{1,2}|[0-9a-fA-F:.,/\s]+|loopback|linklocal|uniquelocal)$/, {
    message: "TRUST_PROXY must be false, true, a hop count, or a list of IPs/CIDRs",
  })
  TRUST_PROXY: string = "false";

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

export function parseTrustProxy(value: string): boolean | number | string {
  const v = value.trim();
  if (v === "false") return false;
  if (v === "true") return true;
  if (/^\d+$/.test(v)) return Number(v);
  return v;
}

export function buildAppConfig(env: Record<string, unknown>) {
  const e = validateEnv(CoreEnv, env, "core");
  const isProduction = e.NODE_ENV === "production";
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
    },
  };
}

/** Inject with `@Inject(appConfig.KEY) private readonly app: AppConfig`. */
export const appConfig = registerAs("app", () => buildAppConfig(process.env));
export type AppConfig = ConfigType<typeof appConfig>;
