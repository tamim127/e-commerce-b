import { Module } from "@nestjs/common";
import { CartModule } from "../cart/cart.module";
import { InventoryModule } from "../inventory/inventory.module";
import { PromotionsModule } from "../promotions/promotions.module";
import { SettingsModule } from "../settings/settings.module";
import { ShippingModule } from "../shipping/shipping.module";
import { TaxModule } from "../tax/tax.module";
import { CartAdapter } from "./cart.adapter";
import { CheckoutController } from "./checkout.controller";
import { CheckoutService } from "./checkout.service";
import { CommerceAdapter } from "./commerce.adapter";
import { CART_PORT, COMMERCE_PORT } from "./ports";

@Module({
  imports: [ShippingModule, SettingsModule, TaxModule, PromotionsModule, InventoryModule, CartModule],
  controllers: [CheckoutController],
  providers: [
    CheckoutService,
    CommerceAdapter,
    CartAdapter,
    { provide: COMMERCE_PORT, useExisting: CommerceAdapter },
    { provide: CART_PORT, useExisting: CartAdapter },
  ],
  exports: [CheckoutService, COMMERCE_PORT, CART_PORT],
})
export class CheckoutModule {}
