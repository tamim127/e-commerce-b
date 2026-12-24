import { Global, Module } from "@nestjs/common";
import { IdempotencyService } from "./idempotency.service";
import { PublicCacheService } from "./public-cache.service";
import { RateLimitService } from "./rate-limit.service";

/** Global shared services (Agent 01). Inject IdempotencyService / RateLimitService / PublicCacheService anywhere. */
@Global()
@Module({
  providers: [IdempotencyService, RateLimitService, PublicCacheService],
  exports: [IdempotencyService, RateLimitService, PublicCacheService],
})
export class CommonModule {}
