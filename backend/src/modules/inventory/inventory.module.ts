import { Module } from "@nestjs/common";
import { AdminInventoryController } from "./admin-inventory.controller";
import { StockAlertsModule } from "../stock-alerts/stock-alerts.module";
import { InventoryService } from "./inventory.service";

/** Stock ledger. Exports InventoryService (decrementForOrder / restockForOrder for checkout). */
@Module({
  imports: [StockAlertsModule],
  controllers: [AdminInventoryController],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}
