import { Module } from "@nestjs/common";
import { PaymentsModule } from "../payments/payments.module";
import { PromotionsModule } from "../promotions/promotions.module";
import { AdminSettingsController, SiteContentController } from "./settings.controller";
import { SettingsService } from "./settings.service";

@Module({
  imports: [PaymentsModule, PromotionsModule],
  controllers: [AdminSettingsController, SiteContentController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
