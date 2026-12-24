import { Global, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuthEventsService } from "./auth-events.service";
import { appConfig, type AppConfig } from "@/config/app.config";
import { AUTH_CONFIG, buildAuthConfig } from "./auth.config";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { RedisService } from "@/common/redis/redis.service";
import { AUTH_RATE_LIMIT_STORE, FallbackRateLimitStore, type RedisLike } from "./rate-limiter";

/** The client only when connected: while Redis is down, commands would queue, so use memory instead. */
export function redisClientIfReady(redis: Pick<RedisService, "client"> & Partial<Pick<RedisService, "usable">>): RedisLike | null {
  // `usable()` also honours the circuit breaker (no waiting for command timeouts while Redis is down).
  const c = redis.usable ? redis.usable() : redis.client && redis.client.status === "ready" ? redis.client : null;
  return c ? (c as unknown as RedisLike) : null;
}
import { SessionService } from "./session.service";

/**
 * Global: registers the default-deny AuthGuard as APP_GUARD and exports AuthEventsService,
 * SessionService and AuthService (UsersModule uses them for profile email changes and suspension).
 * Depends on the global PrismaModule and MailModule.
 */
@Global()
@Module({
  controllers: [AuthController],
  providers: [
    { provide: AUTH_CONFIG, inject: [appConfig.KEY], useFactory: (core: AppConfig) => buildAuthConfig(core, process.env) },
    // D11: shared Redis counters (kb:rl:auth:*) when RedisService has a ready client; in-memory otherwise.
    {
      provide: AUTH_RATE_LIMIT_STORE,
      inject: [RedisService],
      useFactory: (redis: RedisService) =>
        new FallbackRateLimitStore(() => redisClientIfReady(redis), undefined, {
          onSuccess: () => redis.reportSuccess(),
          onFailure: () => redis.reportFailure(),
        }),
    },
    SessionService,
    AuthEventsService,
    AuthService,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [AUTH_CONFIG, AUTH_RATE_LIMIT_STORE, SessionService, AuthEventsService, AuthService],
})
export class AuthModule {}
