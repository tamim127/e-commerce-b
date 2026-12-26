import { Module } from "@nestjs/common";
import { PromotionsModule } from "../promotions/promotions.module";
import { AdminStockAlertsController, StockAlertsController } from "./stock-alerts.controller";
import { StockAlertsService } from "./stock-alerts.service";

/** Back-in-stock alerts (A14, Features v2 #16). NOT registered yet: InventoryModule must import it (see status/agent-14.md). */
@Module({
  imports: [PromotionsModule],
  controllers: [StockAlertsController, AdminStockAlertsController],
  providers: [StockAlertsService],
  exports: [StockAlertsService],
})
export class StockAlertsModule {}
