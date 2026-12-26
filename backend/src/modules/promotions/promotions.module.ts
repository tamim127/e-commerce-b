import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { commerceConfig } from "../catalog/commerce.config";
import { CampaignsService } from "./campaigns.service";
import { CouponService } from "./coupon.service";
import { AdminDealsController, DealsController } from "./deals.controller";
import { DealsService } from "./deals.service";
import { PricingService } from "./pricing.service";
import { AdminCampaignsController, AdminCouponsController, CampaignsController } from "./promotions.controller";
import { StorefrontRevalidateService } from "./storefront-revalidate.service";

/** Coupons, campaigns/flash sales, today's deal (Features v2 #14), effective pricing, storefront revalidation. Exports the checkout contracts. */
@Module({
  imports: [ConfigModule.forFeature(commerceConfig)],
  controllers: [CampaignsController, AdminCouponsController, AdminCampaignsController, DealsController, AdminDealsController],
  providers: [PricingService, CouponService, CampaignsService, StorefrontRevalidateService, DealsService],
  exports: [PricingService, CouponService, StorefrontRevalidateService],
})
export class PromotionsModule {}
