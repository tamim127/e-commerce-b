import { Global, Module } from "@nestjs/common";
import { appConfig, type AppConfig } from "../../config/app.config";
import { RedisService } from "./redis.service";
import { ResilientThrottlerStorage } from "./throttler-storage";

/**
 * Global: inject `RedisService` anywhere (`redis.client` is null when REDIS_URL is not set).
 * Also provides the throttler storage used by the global ThrottlerModule (a provider, so its shutdown hook runs).
 */
@Global()
@Module({
  providers: [
    RedisService,
    {
      provide: ResilientThrottlerStorage,
      inject: [RedisService, appConfig.KEY],
      useFactory: (redis: RedisService, cfg: AppConfig) => new ResilientThrottlerStorage(redis, cfg.throttle.keyPrefix),
    },
  ],
  exports: [RedisService, ResilientThrottlerStorage],
})
export class RedisModule {}
