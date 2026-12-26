import type { PaymentStatusValue } from "../domain/payment-state-machine";

/** Provider codes (match the Prisma `PaymentProvider` enum). */
export const PAYMENT_PROVIDER_CODES = ["COD", "SANDBOX", "STRIPE", "SSLCOMMERZ", "BKASH", "NAGAD", "ROCKET"] as const;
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
  rocket: "ROCKET",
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
  /** 1-based attempt number (a retry after FAILED is a new attempt with a new provider reference). */
  attempt?: number;
  /** Shipping address snapshot (gateways such as SSLCommerz require customer/shipping fields). */
  address?: {
    fullName: string;
    phone: string;
    addressLine: string;
    upazila: string;
    district: string;
    division: string;
    postalCode?: string | null;
  };
  itemCount?: number;
}

/** Non-secret provider facts kept on Payment.providerData (e.g. SSLCommerz val_id, bank_tran_id, risk level). */
export type ProviderMeta = Record<string, string | number | boolean | null>;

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
  /** Sanitised payload to store (never secrets). */
  payload: unknown;
  meta?: ProviderMeta;
}

export interface FetchStatusResult {
  status: PaymentStatusValue;
  amountPaisa?: number;
  raw: unknown;
  /** Stable id for the provider-side fact (e.g. "val:<val_id>") so the same fact from IPN and status fetch is stored once. */
  eventId?: string;
  meta?: ProviderMeta;
}

export interface FetchStatusOptions {
  /** Staff reviewed a transaction the provider flagged as risky and accept it (SSLCommerz risk_level=1). */
  acceptRisk?: boolean;
}

export interface RefundInput {
  paymentId: string;
  providerRef?: string | null;
  amountPaisa: number;
  reason?: string;
  /** Our refund id (sent as the provider-side reference where supported). */
  refundId?: string;
  /** Payment.providerData (e.g. bank_tran_id needed by SSLCommerz refunds). */
  providerData?: unknown;
}

export interface RefundResult {
  status: "SUCCEEDED" | "PENDING" | "FAILED";
  providerRefundId?: string;
  /** Provider message for FAILED (non-secret). */
  error?: string;
}

/**
 * Provider-independent contract. Adapters never mark a payment PAID themselves: they report
 * provider data; PaymentsService applies state transitions after verification.
 */
export interface PaymentProvider {
  readonly code: PaymentProviderCode;
  readonly displayName: string;
  availability(): ProviderAvailability;
  /** Optional: reload settings-backed availability before it is read (manual wallets read the owner's numbers). */
  refresh?(): Promise<void>;
  initiate(input: InitiateInput): Promise<InitiateResult>;
  /** Throws `WebhookVerificationError` for bad signatures, stale timestamps or malformed bodies. */
  verifyWebhook(req: WebhookRequest): VerifiedWebhookEvent | Promise<VerifiedWebhookEvent>;
  fetchStatus(paymentId: string, providerRef?: string | null, options?: FetchStatusOptions): Promise<FetchStatusResult>;
  refund(input: RefundInput): Promise<RefundResult>;
  /** Optional: status of a refund that the provider processes asynchronously. */
  refundStatus?(providerRefundId: string): Promise<RefundResult>;
}

export class WebhookVerificationError extends Error {
  /**
   * @param context.providerRef our own reference named in the rejected body (e.g. SSLCommerz tran_id). Used ONLY to
   *   trigger a server-side status query for that payment; nothing else from the body is trusted.
   * @param context.diagnosticBody raw body, set by a provider only in sandbox mode, for offline replay. Never in live mode.
   */
  constructor(
    message: string,
    readonly context: { providerRef?: string; diagnosticBody?: string } = {},
  ) {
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
