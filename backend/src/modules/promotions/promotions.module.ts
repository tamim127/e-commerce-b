import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { commerceConfig } from "../catalog/commerce.config";
import { CampaignsService } from "./campaigns.service";
import { CouponService } from "./coupon.service";
import { PricingService } from "./pricing.service";
import { AdminCampaignsController, AdminCouponsController, CampaignsController } from "./promotions.controller";
import { StorefrontRevalidateService } from "./storefront-revalidate.service";

/** Coupons, campaigns/flash sales, effective pricing, storefront revalidation. Exports the checkout contracts. */
@Module({
  imports: [ConfigModule.forFeature(commerceConfig)],
  controllers: [CampaignsController, AdminCouponsController, AdminCampaignsController],
  providers: [PricingService, CouponService, CampaignsService, StorefrontRevalidateService],
  exports: [PricingService, CouponService, StorefrontRevalidateService],
})
export class PromotionsModule {}
