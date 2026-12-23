import { Module } from "@nestjs/common";
import { AdminSettingsController, SiteContentController } from "./settings.controller";
import { SettingsService } from "./settings.service";

@Module({
  controllers: [AdminSettingsController, SiteContentController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
