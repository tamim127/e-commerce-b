import { Module } from "@nestjs/common";
import { CartModule } from "../cart/cart.module";
import { InventoryModule } from "../inventory/inventory.module";
import { MediaModule } from "../media/media.module";
import { PromotionsModule } from "../promotions/promotions.module";
import { ReviewsModule } from "../reviews/reviews.module";
import { StockAlertsModule } from "../stock-alerts/stock-alerts.module";
import { WishlistModule } from "../wishlist/wishlist.module";
import { CatalogModule } from "./catalog.module";

/**
 * All A04 commerce modules (one line in app.module.ts). Checkout (A05) imports the individual modules it needs:
 * CartModule (CartService), InventoryModule (InventoryService), PromotionsModule (CouponService, PricingService).
 */
@Module({
  imports: [CatalogModule, MediaModule, InventoryModule, CartModule, WishlistModule, ReviewsModule, PromotionsModule, StockAlertsModule],
  exports: [CatalogModule, InventoryModule, CartModule, PromotionsModule, StockAlertsModule],
})
export class CommerceModule {}
