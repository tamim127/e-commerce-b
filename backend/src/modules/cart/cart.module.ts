import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { commerceConfig } from "../catalog/commerce.config";
import { PromotionsModule } from "../promotions/promotions.module";
import { AbandonedCartsService } from "./abandoned-carts.service";
import { AdminAbandonedCartsController } from "./admin-abandoned-carts.controller";
import { CartController } from "./cart.controller";
import { CartBestCouponController, MeCouponsController } from "./coupon-wallet.controller";
import { CouponWalletService } from "./coupon-wallet.service";
import { CartService } from "./cart.service";

/** Exports CartService (getForRequest / clear for checkout). */
@Module({
  imports: [ConfigModule.forFeature(commerceConfig), PromotionsModule],
  controllers: [CartController, MeCouponsController, CartBestCouponController, AdminAbandonedCartsController],
  providers: [CartService, CouponWalletService, AbandonedCartsService],
  exports: [CartService],
})
export class CartModule {}
