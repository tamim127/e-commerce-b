import { Module, type OnModuleInit } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AuthEventsService } from "../auth/auth-events.service";
import { CheckoutModule } from "../checkout/checkout.module";
import { PaymentsModule } from "../payments/payments.module";
import { OrderPaymentsController } from "./order-payments.controller";
import { AdminOrdersController, OrdersController } from "./orders.controller";
import { ordersConfig } from "./orders.config";
import { OrderRiskService } from "./order-risk";
import { OrdersAdminService } from "./orders-admin.service";
import { OrdersService } from "./orders.service";

/**
 * Orders + checkout + payments + shipping + tax (A05). Register ONLY this module in app.module.ts:
 * it imports CheckoutModule (-> Shipping, Tax) and PaymentsModule.
 */
@Module({
  imports: [ConfigModule.forFeature(ordersConfig), CheckoutModule, PaymentsModule],
  controllers: [OrdersController, AdminOrdersController, OrderPaymentsController],
  providers: [OrdersService, OrdersAdminService, OrderRiskService],
  exports: [OrdersService],
})
export class OrdersModule implements OnModuleInit {
  constructor(
    private readonly authEvents: AuthEventsService,
    private readonly orders: OrdersService,
  ) {}

  /** On sign-in, attach guest orders whose email equals the account's VERIFIED email (see OrdersService.claimGuestOrders). */
  onModuleInit(): void {
    this.authEvents.onLogin(async ({ userId }) => {
      await this.orders.claimGuestOrders(userId);
    });
  }
}
