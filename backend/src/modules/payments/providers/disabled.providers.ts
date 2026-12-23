import { Injectable } from "@nestjs/common";
import {
  ProviderUnavailableError,
  WebhookVerificationError,
  type FetchStatusResult,
  type InitiateResult,
  type PaymentProvider,
  type PaymentProviderCode,
  type ProviderAvailability,
  type RefundResult,
  type VerifiedWebhookEvent,
} from "./payment-provider";

/**
 * Placeholder adapter for a real gateway that has no merchant account/credentials yet
 * (engineering/BLOCKERS.md B2). It always reports NOT_CONFIGURED and refuses every operation;
 * it never simulates success. engineering/PAYMENTS.md lists what each integration needs.
 */
abstract class NotConfiguredProvider implements PaymentProvider {
  abstract readonly code: PaymentProviderCode;
  abstract readonly displayName: string;
  protected abstract readonly env: string[];

  availability(): ProviderAvailability {
    return { enabled: false, reason: "NOT_CONFIGURED", requiredEnv: [...this.env] };
  }
  async initiate(): Promise<InitiateResult> {
    throw new ProviderUnavailableError(this.code, "NOT_CONFIGURED");
  }
  verifyWebhook(): VerifiedWebhookEvent {
    throw new WebhookVerificationError(`${this.code} adapter not configured`);
  }
  async fetchStatus(): Promise<FetchStatusResult> {
    throw new ProviderUnavailableError(this.code, "NOT_CONFIGURED");
  }
  async refund(): Promise<RefundResult> {
    throw new ProviderUnavailableError(this.code, "NOT_CONFIGURED");
  }
}

@Injectable()
export class StripePaymentProvider extends NotConfiguredProvider {
  readonly code = "STRIPE" as const;
  readonly displayName = "ডেবিট / ক্রেডিট কার্ড (Stripe)";
  protected readonly env = ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_PUBLISHABLE_KEY"];
}

@Injectable()
export class SslcommerzPaymentProvider extends NotConfiguredProvider {
  readonly code = "SSLCOMMERZ" as const;
  readonly displayName = "SSLCOMMERZ";
  protected readonly env = ["SSLCOMMERZ_STORE_ID", "SSLCOMMERZ_STORE_PASSWORD", "SSLCOMMERZ_SANDBOX"];
}

@Injectable()
export class BkashPaymentProvider extends NotConfiguredProvider {
  readonly code = "BKASH" as const;
  readonly displayName = "bKash";
  protected readonly env = ["BKASH_APP_KEY", "BKASH_APP_SECRET", "BKASH_USERNAME", "BKASH_PASSWORD", "BKASH_BASE_URL"];
}

@Injectable()
export class NagadPaymentProvider extends NotConfiguredProvider {
  readonly code = "NAGAD" as const;
  readonly displayName = "Nagad";
  protected readonly env = ["NAGAD_MERCHANT_ID", "NAGAD_MERCHANT_PRIVATE_KEY", "NAGAD_PG_PUBLIC_KEY", "NAGAD_BASE_URL"];
}
