import { Throttle } from "@nestjs/throttler";
import { buildAppConfig, type AppConfig } from "../config/app.config";

let snapshot: AppConfig | undefined;

/** Config read lazily at request time (decorators run at import time, before ConfigModule). */
function cfg(): AppConfig {
  snapshot ??= buildAppConfig(process.env);
  return snapshot;
}

/** Test helper: forget the cached snapshot after changing process.env. */
export function resetThrottleConfigCache(): void {
  snapshot = undefined;
}

/**
 * Auth-route limit (THROTTLE_AUTH_LIMIT per THROTTLE_AUTH_TTL_MS, default 5/min/IP). Use on login, register,
 * password reset: `@AuthThrottle() @Post("login")`. Overrides the global default for that handler.
 */
export const AuthThrottle = () =>
  Throttle({
    default: {
      limit: () => cfg().throttle.auth.limit,
      ttl: () => cfg().throttle.auth.ttlMs,
    },
  });
