import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { OrdersModule } from "../orders/orders.module";
import { PaymentsModule } from "../payments/payments.module";
import { ordersConfig } from "../orders/orders.config";
import { courierConfig } from "./courier.config";
import { AdminCourierController, CourierWebhooksController } from "./courier.controller";
import { CourierEvents } from "./courier-events";
import { CourierService } from "./courier.service";
import { RealtimeGateway } from "./realtime.gateway";

/** Courier parcels (RedX, Steadfast) and the Socket.IO live-update gateway. */
@Module({
  imports: [ConfigModule.forFeature(courierConfig), ConfigModule.forFeature(ordersConfig), OrdersModule, PaymentsModule],
  controllers: [AdminCourierController, CourierWebhooksController],
  providers: [CourierService, CourierEvents, RealtimeGateway],
  exports: [CourierService],
})
export class CourierModule {}
