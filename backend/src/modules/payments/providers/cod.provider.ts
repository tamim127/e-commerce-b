import { Injectable } from "@nestjs/common";
import {
  WebhookVerificationError,
  type FetchStatusResult,
  type InitiateResult,
  type PaymentProvider,
  type ProviderAvailability,
  type RefundResult,
  type VerifiedWebhookEvent,
} from "./payment-provider";

/**
 * Cash on delivery. No external system: the payment stays PENDING until staff record the cash
 * collection (COD_COLLECTION) or the order is cancelled. Refunds are manual records (cash/bank
 * transfer handled outside the system) and are reported as SUCCEEDED once staff record them.
 */
@Injectable()
export class CodPaymentProvider implements PaymentProvider {
  readonly code = "COD" as const;
  readonly displayName = "ক্যাশ অন ডেলিভারি";

  availability(): ProviderAvailability {
    const disabled = (process.env.PAYMENT_COD_ENABLED ?? "true").toLowerCase() === "false";
    return disabled ? { enabled: false, reason: "DISABLED", requiredEnv: [] } : { enabled: true, requiredEnv: [] };
  }

  async initiate(): Promise<InitiateResult> {
    return { status: "PENDING" };
  }

  verifyWebhook(): VerifiedWebhookEvent {
    throw new WebhookVerificationError("COD has no webhooks");
  }

  async fetchStatus(): Promise<FetchStatusResult> {
    // No remote source of truth for cash; reconciliation compares against staff records only.
    return { status: "PENDING", raw: { note: "COD has no remote status" } };
  }

  async refund(): Promise<RefundResult> {
    return { status: "SUCCEEDED" };
  }
}
