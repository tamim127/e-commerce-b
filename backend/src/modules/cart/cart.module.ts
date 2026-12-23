import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { commerceConfig } from "../catalog/commerce.config";
import { PromotionsModule } from "../promotions/promotions.module";
import { CartController } from "./cart.controller";
import { CartService } from "./cart.service";

/** Exports CartService (getForRequest / clear for checkout). */
@Module({
  imports: [ConfigModule.forFeature(commerceConfig), PromotionsModule],
  controllers: [CartController],
  providers: [CartService],
  exports: [CartService],
})
export class CartModule {}
