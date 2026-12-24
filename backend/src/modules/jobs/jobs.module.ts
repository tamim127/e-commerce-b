import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { OrdersModule } from "../orders/orders.module";
import { ordersConfig } from "../orders/orders.config";
import { JobsService } from "./jobs.service";
import { RetentionService } from "./retention.service";

/** Background housekeeping (unpaid-order expiry, COD auto-cancel, retention purge). Register once in app.module.ts. */
@Module({
  imports: [ConfigModule.forFeature(ordersConfig), OrdersModule],
  providers: [JobsService, RetentionService],
  exports: [JobsService, RetentionService],
})
export class JobsModule {}
