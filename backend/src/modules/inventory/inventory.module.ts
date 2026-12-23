import { Module } from "@nestjs/common";
import { AdminInventoryController } from "./admin-inventory.controller";
import { InventoryService } from "./inventory.service";

/** Stock ledger. Exports InventoryService (decrementForOrder / restockForOrder for checkout). */
@Module({
  controllers: [AdminInventoryController],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}
