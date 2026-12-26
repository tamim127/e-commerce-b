import { Module } from "@nestjs/common";
import { PromotionsModule } from "../promotions/promotions.module";
import { AdminContentController, PublicContentController } from "./content.controller";
import { ContentService } from "./content.service";

@Module({
  imports: [PromotionsModule],
  controllers: [PublicContentController, AdminContentController],
  providers: [ContentService],
  exports: [ContentService],
})
export class ContentModule {}
