import { Module } from "@nestjs/common";
import { AdminPaymentsController, PaymentsController } from "./payments.controller";
import { PaymentProofsService } from "./payment-proofs.service";
import { PaymentsService } from "./payments.service";
import { CodPaymentProvider } from "./providers/cod.provider";
import { StripePaymentProvider } from "./providers/disabled.providers";
import { BkashPaymentProvider, NagadPaymentProvider, RocketPaymentProvider } from "./providers/manual-wallet.provider";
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
  RocketPaymentProvider,
];

@Module({
  controllers: [PaymentsController, AdminPaymentsController],
  providers: [
    ...adapters,
    { provide: PAYMENT_PROVIDERS, useFactory: (...list: unknown[]) => list, inject: adapters },
    PaymentsService,
    PaymentProofsService,
  ],
  exports: [PaymentsService, PaymentProofsService],
})
export class PaymentsModule {}
