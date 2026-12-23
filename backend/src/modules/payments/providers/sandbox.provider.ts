import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { isPaymentStatus, type PaymentStatusValue } from "../domain/payment-state-machine";
import { sandboxPageToken, signPayload, verifySignature } from "../domain/webhook-signature";
import {
  ProviderUnavailableError,
  WebhookVerificationError,
  type FetchStatusResult,
  type InitiateInput,
  type InitiateResult,
  type PaymentProvider,
  type ProviderAvailability,
  type RefundInput,
  type RefundResult,
  type VerifiedWebhookEvent,
  type WebhookRequest,
} from "./payment-provider";

export const SANDBOX_SIGNATURE_HEADER = "x-kb-sandbox-signature";

export interface SandboxEventPayload {
  id: string;
  type: "payment.succeeded" | "payment.failed" | "payment.refunded";
  createdAt: string;
  data: { paymentId: string; providerRef: string; status: PaymentStatusValue; amountPaisa: number };
}

/**
 * DEVELOPMENT/TEST ONLY simulated gateway. Enabled only with PAYMENT_SANDBOX_ENABLED=true and a
 * PAYMENT_SANDBOX_SECRET, and always refused when NODE_ENV=production. No money moves.
 *
 * Flow: initiate -> redirect to the backend-hosted sandbox page -> Pay/Fail button -> the backend
 * builds an HMAC-signed event and passes it through the same webhook verification as a real
 * provider. The "remote" ledger below stands in for the gateway's own records (in memory).
 */
@Injectable()
export class SandboxPaymentProvider implements PaymentProvider {
  readonly code = "SANDBOX" as const;
  readonly displayName = "Sandbox (ডেভেলপমেন্ট টেস্ট, কোনো প্রকৃত লেনদেন নয়)";
  private readonly remote = new Map<string, { status: PaymentStatusValue; amountPaisa: number }>();

  availability(): ProviderAvailability {
    const requiredEnv = ["PAYMENT_SANDBOX_ENABLED", "PAYMENT_SANDBOX_SECRET"];
    if ((process.env.NODE_ENV ?? "").toLowerCase() === "production")
      return { enabled: false, reason: "DISABLED_IN_PRODUCTION", requiredEnv };
    if ((process.env.PAYMENT_SANDBOX_ENABLED ?? "").toLowerCase() !== "true") return { enabled: false, reason: "DISABLED", requiredEnv };
    if (!this.secretOrNull()) return { enabled: false, reason: "NOT_CONFIGURED", requiredEnv };
    return { enabled: true, requiredEnv };
  }

  private secretOrNull(): string | null {
    const s = process.env.PAYMENT_SANDBOX_SECRET ?? "";
    return s.length >= 16 ? s : null;
  }

  private secret(): string {
    const a = this.availability();
    if (!a.enabled) throw new ProviderUnavailableError(this.code, a.reason ?? "DISABLED");
    return this.secretOrNull() as string;
  }

  pageToken(paymentId: string): string {
    return sandboxPageToken(this.secret(), paymentId);
  }

  async initiate(input: InitiateInput): Promise<InitiateResult> {
    const token = this.pageToken(input.paymentId);
    const providerRef = `sbx_${input.paymentId}`;
    this.remote.set(providerRef, { status: "PENDING", amountPaisa: input.amountPaisa });
    return {
      status: "PENDING",
      providerRef,
      redirectUrl: `/api/v1/payments/sandbox/${input.paymentId}?token=${encodeURIComponent(token)}`,
    };
  }

  /** Builds the signed webhook the simulated gateway would send (used by the sandbox page). */
  buildSignedEvent(
    paymentId: string,
    outcome: "PAID" | "FAILED",
    amountPaisa: number,
    now = new Date(),
  ): { rawBody: string; headers: Record<string, string>; event: SandboxEventPayload } {
    const providerRef = `sbx_${paymentId}`;
    this.remote.set(providerRef, { status: outcome, amountPaisa });
    const event: SandboxEventPayload = {
      id: `sbx_evt_${randomUUID()}`,
      type: outcome === "PAID" ? "payment.succeeded" : "payment.failed",
      createdAt: now.toISOString(),
      data: { paymentId, providerRef, status: outcome, amountPaisa },
    };
    const rawBody = JSON.stringify(event);
    const header = signPayload(this.secret(), rawBody, Math.floor(now.getTime() / 1000));
    return { rawBody, headers: { [SANDBOX_SIGNATURE_HEADER]: header, "content-type": "application/json" }, event };
  }

  verifyWebhook(req: WebhookRequest): VerifiedWebhookEvent {
    const secret = this.secret();
    const raw = req.headers[SANDBOX_SIGNATURE_HEADER];
    const header = Array.isArray(raw) ? raw[0] : raw;
    const check = verifySignature(secret, req.rawBody, header, Math.floor(Date.now() / 1000));
    if (!check.ok) throw new WebhookVerificationError(`signature ${check.reason}`);
    let body: SandboxEventPayload;
    try {
      body = JSON.parse(req.rawBody) as SandboxEventPayload;
    } catch {
      throw new WebhookVerificationError("malformed body");
    }
    const d = body?.data;
    if (
      typeof body?.id !== "string" ||
      !d ||
      typeof d.paymentId !== "string" ||
      !isPaymentStatus(d.status) ||
      !Number.isSafeInteger(d.amountPaisa)
    ) {
      throw new WebhookVerificationError("malformed event");
    }
    return {
      eventId: body.id,
      type: body.type,
      paymentId: d.paymentId,
      providerRef: d.providerRef,
      status: d.status,
      amountPaisa: d.amountPaisa,
      payload: body,
    };
  }

  async fetchStatus(paymentId: string, providerRef?: string | null): Promise<FetchStatusResult> {
    this.secret();
    const r = this.remote.get(providerRef ?? `sbx_${paymentId}`);
    if (!r) return { status: "PENDING", raw: { known: false, note: "sandbox ledger is in memory and resets on restart" } };
    return { status: r.status, amountPaisa: r.amountPaisa, raw: { known: true, ...r } };
  }

  async refund(input: RefundInput): Promise<RefundResult> {
    this.secret();
    const ref = input.providerRef ?? `sbx_${input.paymentId}`;
    const r = this.remote.get(ref);
    if (r) this.remote.set(ref, { ...r, status: "REFUNDED" });
    return { status: "SUCCEEDED", providerRefundId: `sbx_rf_${randomUUID()}` };
  }
}
