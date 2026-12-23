import { Module } from "@nestjs/common";
import { AdminPaymentsController, PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";
import { CodPaymentProvider } from "./providers/cod.provider";
import { BkashPaymentProvider, NagadPaymentProvider, StripePaymentProvider } from "./providers/disabled.providers";
import { PAYMENT_PROVIDERS } from "./providers/payment-provider";
import { SandboxPaymentProvider } from "./providers/sandbox.provider";
import { SslcommerzPaymentProvider } from "./providers/sslcommerz.provider";

const adapters = [
  CodPaymentProvider,
  SandboxPaymentProvider,
  StripePaymentProvider,
  SslcommerzPaymentProvider,
  BkashPaymentProvider,
  NagadPaymentProvider,
];

@Module({
  controllers: [PaymentsController, AdminPaymentsController],
  providers: [...adapters, { provide: PAYMENT_PROVIDERS, useFactory: (...list: unknown[]) => list, inject: adapters }, PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
