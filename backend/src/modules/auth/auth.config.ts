import { parseAllowedOrigins } from "./origin.util";

export const SESSION_COOKIE = "kb_session";
export const DAY_MS = 24 * 60 * 60 * 1000;

export interface AuthConfig {
  allowedOrigins: string[];
  cookieSecure: boolean;
  cookieDomain?: string;
  /** Sliding expiry: a session unused for this long expires. */
  sessionIdleMs: number;
  /** Absolute lifetime regardless of activity. */
  sessionAbsoluteMs: number;
  /** lastSeenAt/expiresAt are only written when older than this, to avoid a DB write per request. */
  sessionTouchIntervalMs: number;
  verifyTokenTtlMs: number;
  resetTokenTtlMs: number;
  /** Auth endpoint limiter (THROTTLE_AUTH_LIMIT per THROTTLE_AUTH_TTL_MS, per IP+email). Off with THROTTLE_ENABLED=false. */
  rateLimitEnabled: boolean;
  loginLimit: number;
  loginWindowMs: number;
  /** Public URL of the storefront used in email links (APP_URL). */
  webBaseUrl: string;
}

/** Subset of A01's core AppConfig this module uses. */
export interface CoreAuthInputs {
  webOrigins: string[];
  cookieSecure: boolean;
  appUrl: string;
  throttle: { enabled: boolean; auth: { limit: number; ttlMs: number } };
}

/**
 * Core values come from A01's validated appConfig: WEB_ORIGIN, COOKIE_SECURE, APP_URL and the auth
 * limiter THROTTLE_ENABLED / THROTTLE_AUTH_LIMIT / THROTTLE_AUTH_TTL_MS (default 5 per 60000 ms, per IP+email).
 * Auth-specific optional keys read here: COOKIE_DOMAIN, SESSION_IDLE_DAYS (30), SESSION_ABSOLUTE_DAYS (90).
 */
export function buildAuthConfig(core: CoreAuthInputs, env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const idleDays = int(env.SESSION_IDLE_DAYS, 30);
  const absoluteDays = Math.max(idleDays, int(env.SESSION_ABSOLUTE_DAYS, 90));
  return {
    allowedOrigins: parseAllowedOrigins(core.webOrigins.join(",")),
    cookieSecure: core.cookieSecure,
    cookieDomain: env.COOKIE_DOMAIN || undefined,
    sessionIdleMs: idleDays * DAY_MS,
    sessionAbsoluteMs: absoluteDays * DAY_MS,
    sessionTouchIntervalMs: 60 * 1000,
    verifyTokenTtlMs: 24 * 60 * 60 * 1000,
    resetTokenTtlMs: 30 * 60 * 1000,
    rateLimitEnabled: core.throttle.enabled,
    loginLimit: core.throttle.auth.limit,
    loginWindowMs: core.throttle.auth.ttlMs,
    webBaseUrl: core.appUrl.replace(/\/+$/, ""),
  };
}

const int = (v: string | undefined, d: number) => (v && /^\d+$/.test(v) && Number(v) > 0 ? Number(v) : d);

/** Standalone variant (CLI, unit tests): reads the core keys straight from env with the same defaults. */
export function loadAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  return buildAuthConfig(
    {
      webOrigins: (env.WEB_ORIGIN ?? "http://localhost:3000").split(","),
      cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === "true" : env.NODE_ENV === "production",
      appUrl: env.APP_URL ?? "http://localhost:3000",
      throttle: {
        enabled: (env.THROTTLE_ENABLED ?? env.RATE_LIMIT_ENABLED) !== "false",
        auth: { limit: int(env.THROTTLE_AUTH_LIMIT, 5), ttlMs: int(env.THROTTLE_AUTH_TTL_MS, 60_000) },
      },
    },
    env,
  );
}

export const AUTH_CONFIG = Symbol("AUTH_CONFIG");
