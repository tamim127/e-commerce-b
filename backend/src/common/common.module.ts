import { Global, Module } from "@nestjs/common";
import { IdempotencyService } from "./idempotency.service";

/** Global shared services (Agent 01). Inject IdempotencyService anywhere. */
@Global()
@Module({ providers: [IdempotencyService], exports: [IdempotencyService] })
export class CommonModule {}
