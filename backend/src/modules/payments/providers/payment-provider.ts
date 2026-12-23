import type { PaymentStatusValue } from "../domain/payment-state-machine";

/** Provider codes (match the Prisma `PaymentProvider` enum). */
export const PAYMENT_PROVIDER_CODES = ["COD", "SANDBOX", "STRIPE", "SSLCOMMERZ", "BKASH", "NAGAD"] as const;
export type PaymentProviderCode = (typeof PAYMENT_PROVIDER_CODES)[number];

/** Checkout `paymentMethod` values (lower case, as the storefront sends them) -> provider. */
export const PAYMENT_METHOD_TO_PROVIDER: Readonly<Record<string, PaymentProviderCode>> = {
  cod: "COD",
  sandbox: "SANDBOX",
  card: "STRIPE",
  stripe: "STRIPE",
  sslcommerz: "SSLCOMMERZ",
  bkash: "BKASH",
  nagad: "NAGAD",
};

export interface ProviderAvailability {
  enabled: boolean;
  /** Machine reason when disabled: NOT_CONFIGURED | DISABLED_IN_PRODUCTION | DISABLED. */
  reason?: string;
  /** Environment variables the adapter needs (names only, never values). */
  requiredEnv: string[];
}

export interface InitiateInput {
  paymentId: string;
  orderNumber: string;
  amountPaisa: number;
  currency: "BDT";
  customer: { name: string; email?: string | null; phone: string };
}

export interface InitiateResult {
  status: PaymentStatusValue;
  /** Hosted payment page (relative URLs are served through the web origin). */
  redirectUrl?: string;
  providerRef?: string;
}

export interface WebhookRequest {
  headers: Record<string, string | string[] | undefined>;
  rawBody: string;
}

/** A webhook that passed signature verification. */
export interface VerifiedWebhookEvent {
  /** Provider's unique event id (stored for idempotency). */
  eventId: string;
  type: string;
  /** Our Payment id or the provider reference used to find the payment. */
  paymentId?: string;
  providerRef?: string;
  /** Status the provider reports for the payment. */
  status: PaymentStatusValue;
  amountPaisa?: number;
  payload: unknown;
}

export interface FetchStatusResult {
  status: PaymentStatusValue;
  amountPaisa?: number;
  raw: unknown;
}

export interface RefundInput {
  paymentId: string;
  providerRef?: string | null;
  amountPaisa: number;
  reason?: string;
}

export interface RefundResult {
  status: "SUCCEEDED" | "PENDING" | "FAILED";
  providerRefundId?: string;
}

/**
 * Provider-independent contract. Adapters never mark a payment PAID themselves: they report
 * provider data; PaymentsService applies state transitions after verification.
 */
export interface PaymentProvider {
  readonly code: PaymentProviderCode;
  readonly displayName: string;
  availability(): ProviderAvailability;
  initiate(input: InitiateInput): Promise<InitiateResult>;
  /** Throws `WebhookVerificationError` for bad signatures, stale timestamps or malformed bodies. */
  verifyWebhook(req: WebhookRequest): VerifiedWebhookEvent;
  fetchStatus(paymentId: string, providerRef?: string | null): Promise<FetchStatusResult>;
  refund(input: RefundInput): Promise<RefundResult>;
}

export class WebhookVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebhookVerificationError";
  }
}

export class ProviderUnavailableError extends Error {
  constructor(
    readonly provider: PaymentProviderCode,
    readonly reason: string,
  ) {
    super(`${provider} unavailable: ${reason}`);
    this.name = "ProviderUnavailableError";
  }
}

export const PAYMENT_PROVIDERS = Symbol("PAYMENT_PROVIDERS");
