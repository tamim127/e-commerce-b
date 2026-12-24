import { parseAllowedOrigins } from "./origin.util";

export const SESSION_COOKIE = "kb_session";
export const DAY_MS = 24 * 60 * 60 * 1000;
export const HOUR_MS = 60 * 60 * 1000;
/** The one role that is NOT staff. Any other role makes an account staff/admin (shorter sessions, H4). */
export const CUSTOMER_ROLE_NAME = "customer";

export interface AuthConfig {
  allowedOrigins: string[];
  cookieSecure: boolean;
  cookieDomain?: string;
  /** Sliding expiry: a session unused for this long expires. */
  sessionIdleMs: number;
  /** Absolute lifetime regardless of activity. */
  sessionAbsoluteMs: number;
  /** Staff/admin accounts (any role other than `customer`): shorter idle and absolute lifetime than customers (H4). */
  staffSessionIdleMs: number;
  staffSessionAbsoluteMs: number;
  /** Per-account lockout: this many FAILED logins for one email within the window lock logins for that email (any IP) until the window ends. */
  lockoutFailures: number;
  lockoutWindowMs: number;
  /** Credential stuffing: FAILED logins from one IP (IPv6: /64) across ALL emails within the window; then 429 for that IP. */
  ipFailureLimit: number;
  ipFailureWindowMs: number;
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
 * Auth-specific optional keys read here: COOKIE_DOMAIN, SESSION_IDLE_DAYS (30), SESSION_ABSOLUTE_DAYS (90) for customers;
 * STAFF_SESSION_IDLE_HOURS (8) and STAFF_SESSION_ABSOLUTE_DAYS (7) for staff/admin accounts;
 * AUTH_LOCKOUT_FAILURES (10) / AUTH_LOCKOUT_WINDOW_MINUTES (15) per account; AUTH_IP_FAILURE_LIMIT (30) /
 * AUTH_IP_FAILURE_WINDOW_MINUTES (10) per IP across emails.
 */
export function buildAuthConfig(core: CoreAuthInputs, env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const idleDays = int(env.SESSION_IDLE_DAYS, 30);
  const absoluteDays = Math.max(idleDays, int(env.SESSION_ABSOLUTE_DAYS, 90));
  const staffIdleMs = int(env.STAFF_SESSION_IDLE_HOURS, 8) * HOUR_MS;
  return {
    allowedOrigins: parseAllowedOrigins(core.webOrigins.join(",")),
    cookieSecure: core.cookieSecure,
    cookieDomain: env.COOKIE_DOMAIN || undefined,
    sessionIdleMs: idleDays * DAY_MS,
    sessionAbsoluteMs: absoluteDays * DAY_MS,
    staffSessionIdleMs: staffIdleMs,
    staffSessionAbsoluteMs: Math.max(staffIdleMs, int(env.STAFF_SESSION_ABSOLUTE_DAYS, 7) * DAY_MS),
    lockoutFailures: int(env.AUTH_LOCKOUT_FAILURES, 10),
    lockoutWindowMs: int(env.AUTH_LOCKOUT_WINDOW_MINUTES, 15) * 60_000,
    ipFailureLimit: int(env.AUTH_IP_FAILURE_LIMIT, 30),
    ipFailureWindowMs: int(env.AUTH_IP_FAILURE_WINDOW_MINUTES, 10) * 60_000,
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
