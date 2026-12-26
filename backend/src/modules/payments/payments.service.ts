import { HttpStatus, Inject, Injectable, Logger } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { AppError } from "../../common/contracts";
import { Prisma, type Payment, type PaymentProvider as PaymentProviderEnum, type PaymentStatus } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { paisaToDecimalString, paisaToTaka, toPaisa } from "../checkout/domain/totals";
import { lockOrder, lockPayment, transitionOrder } from "../orders/order-transitions";
import {
  canTransitionPayment,
  sourceMayApply,
  statusAfterRefund,
  type PaymentStatusValue,
  type PaymentTransitionSource,
} from "./domain/payment-state-machine";
import {
  PAYMENT_METHOD_TO_PROVIDER,
  PAYMENT_PROVIDERS,
  ProviderUnavailableError,
  WebhookVerificationError,
  type PaymentProvider,
  type PaymentProviderCode,
  type FetchStatusResult,
  type RefundResult,
  type VerifiedWebhookEvent,
} from "./providers/payment-provider";
import { isManualWalletProvider, type ManualWalletAdapter } from "./providers/manual-wallet.provider";
import { readSetting } from "../settings/setting-reader";
import type { SandboxPaymentProvider } from "./providers/sandbox.provider";
import type { SslcommerzPaymentProvider } from "./providers/sslcommerz.provider";

type Tx = Prisma.TransactionClient;

export interface PaymentMethodView {
  method: string;
  provider: PaymentProviderCode;
  name: string;
  enabled: boolean;
  /** Present when disabled: NOT_CONFIGURED | DISABLED | DISABLED_IN_PRODUCTION. */
  reason?: string;
  /** true for simulated (sandbox) providers: no real money moves. */
  simulated: boolean;
  /** Manual wallet "send money": the store's number the customer sends to. */
  manual?: { receiver: string; accountType: "personal" };
  /** COD only: the delivery charge is paid in advance by one of these wallets. */
  advance?: { mode: "delivery"; wallets: Array<{ method: string; provider: string; name: string; receiver: string }> };
}

export interface InitiateView {
  orderNumber: string;
  provider: PaymentProviderCode;
  status: PaymentStatusValue;
  redirectUrl?: string;
}

const METHOD_ORDER: Array<[string, PaymentProviderCode]> = [
  ["cod", "COD"],
  ["bkash", "BKASH"],
  ["nagad", "NAGAD"],
  ["rocket", "ROCKET"],
  ["sslcommerz", "SSLCOMMERZ"],
  ["sandbox", "SANDBOX"],
  ["card", "STRIPE"],
];

export const methodUnavailable = (method: string, reason = "NOT_CONFIGURED") =>
  new AppError(HttpStatus.UNPROCESSABLE_ENTITY, "PAYMENT_METHOD_UNAVAILABLE", "এই পেমেন্ট পদ্ধতিটি এখন চালু নেই। অন্য একটি পদ্ধতি বেছে নিন।", {
    fieldErrors: { paymentMethod: `${method}: ${reason}` },
    details: { method, reason },
  });

const PAYMENT_TIMESTAMP: Partial<Record<PaymentStatusValue, "paidAt" | "authorizedAt" | "failedAt">> = {
  PAID: "paidAt",
  AUTHORIZED: "authorizedAt",
  FAILED: "failedAt",
};

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly byCode: Map<PaymentProviderCode, PaymentProvider>;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_PROVIDERS) providers: PaymentProvider[],
  ) {
    this.byCode = new Map(providers.map((p) => [p.code, p]));
  }

  provider(code: PaymentProviderCode): PaymentProvider {
    const p = this.byCode.get(code);
    if (!p) throw new AppError(HttpStatus.NOT_FOUND, "NOT_FOUND", "পেমেন্ট প্রোভাইডার পাওয়া যায়নি।");
    return p;
  }

  sandbox(): SandboxPaymentProvider {
    return this.provider("SANDBOX") as SandboxPaymentProvider;
  }

  /** Reloads settings-backed availability (the store's wallet numbers) for every provider that has it. */
  private async refreshAvailability(): Promise<void> {
    await Promise.all([...this.byCode.values()].map((p) => p.refresh?.()));
  }

  /** Forget cached wallet numbers right after the owner changed them in Settings. */
  invalidateWalletCache(): void {
    for (const p of this.byCode.values()) (p as Partial<ManualWalletAdapter>).invalidate?.();
  }

  /** The store's number for a manual wallet provider, or null when it is not set. */
  walletReceiver(code: PaymentProviderCode): string | null {
    const p = this.byCode.get(code) as Partial<ManualWalletAdapter> | undefined;
    return p?.receiverNumber?.() ?? null;
  }

  /** COD advance mode from Settings ("off" | "delivery"). */
  async codAdvanceMode(): Promise<"off" | "delivery"> {
    return (await readSetting(this.prisma, "codAdvanceMode")) === "delivery" ? "delivery" : "off";
  }

  /** GET /payments/methods: every method with its real availability (no fake "enabled"). The sandbox is listed only when enabled. */
  async listMethods(): Promise<PaymentMethodView[]> {
    await this.refreshAvailability();
    const advanceMode = await this.codAdvanceMode();
    const views = METHOD_ORDER.filter(([, code]) => this.byCode.has(code))
      .map(([method, code]): PaymentMethodView => {
        const p = this.provider(code);
        const a = p.availability();
        const receiver = isManualWalletProvider(code) ? this.walletReceiver(code) : null;
        return {
          method,
          provider: code,
          name: p.displayName,
          enabled: a.enabled,
          ...(a.enabled ? {} : { reason: a.reason }),
          simulated: code === "SANDBOX",
          ...(a.enabled && receiver ? { manual: { receiver, accountType: "personal" as const } } : {}),
        };
      })
      .filter((m) => m.enabled || m.provider !== "SANDBOX");
    if (advanceMode === "delivery") {
      const wallets = views
        .filter((m) => m.enabled && m.manual)
        .map((m) => ({ method: m.method, provider: m.provider, name: m.name, receiver: m.manual!.receiver }));
      const cod = views.find((m) => m.provider === "COD");
      // Without any wallet number the advance cannot be paid, so COD is offered without it rather than blocking every order.
      if (cod && wallets.length > 0) cod.advance = { mode: "delivery", wallets };
    }
    return views;
  }

  /** Maps the checkout `paymentMethod` to an ENABLED provider or throws 422 PAYMENT_METHOD_UNAVAILABLE. */
  async resolveForCheckout(method: string): Promise<PaymentProviderCode> {
    const code = PAYMENT_METHOD_TO_PROVIDER[method];
    if (!code || !this.byCode.has(code)) throw methodUnavailable(method, "UNKNOWN_METHOD");
    await this.provider(code).refresh?.();
    const a = this.provider(code).availability();
    if (!a.enabled) throw methodUnavailable(method, a.reason);
    return code;
  }

  // ───────────── initiate / retry ─────────────

  /**
   * Starts (or resumes) the provider flow for an order awaiting payment. A FAILED payment is retried
   * with a new attempt row. Never marks anything PAID.
   */
  async initiate(orderId: string, pendingTtlMinutes: number): Promise<InitiateView> {
    const plan = await this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, orderId);
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: {
          payments: { orderBy: { createdAt: "desc" }, take: 1 },
          addresses: { where: { type: "SHIPPING" } },
          items: { select: { quantity: true } },
        },
      });
      const latest = order.payments[0];
      const provider = order.paymentProvider as PaymentProviderCode;
      const done = (status: PaymentStatusValue, redirectUrl?: string) => ({
        kind: "done" as const,
        view: { orderNumber: order.orderNumber, provider, status, ...(redirectUrl ? { redirectUrl } : {}) } as InitiateView,
      });
      if (provider === "COD") return done((latest?.status ?? "PENDING") as PaymentStatusValue);
      // Manual wallets have no gateway session: the customer's proof + staff verification decide the payment.
      if (isManualWalletProvider(provider)) return done((latest?.status ?? "PENDING") as PaymentStatusValue);
      if (
        latest &&
        (latest.status === "PAID" ||
          latest.status === "AUTHORIZED" ||
          latest.status === "PARTIALLY_REFUNDED" ||
          latest.status === "REFUNDED")
      ) {
        return done(latest.status as PaymentStatusValue);
      }
      if (order.status !== "PENDING_PAYMENT") {
        throw new AppError(HttpStatus.CONFLICT, "CONFLICT", "এই অর্ডারের জন্য এখন পেমেন্ট করা যাবে না।", {
          details: { orderStatus: order.status },
        });
      }
      const now = new Date();
      const expiresAt = new Date(now.getTime() + pendingTtlMinutes * 60_000);
      if (latest && latest.status === "PENDING" && latest.redirectUrl && (!latest.expiresAt || latest.expiresAt > now)) {
        return done("PENDING", latest.redirectUrl);
      }
      let payment: Payment;
      if (!latest || latest.status === "FAILED" || latest.status === "CANCELLED") {
        payment = await tx.payment.create({
          data: {
            orderId,
            provider,
            status: "PENDING",
            amount: order.grandTotal,
            currency: order.currency,
            attempt: (latest?.attempt ?? 0) + 1,
            expiresAt,
          },
        });
        await tx.order.update({ where: { id: orderId }, data: { paymentStatus: "PENDING" } });
      } else {
        payment = latest;
      }
      return {
        kind: "call" as const,
        payment,
        provider,
        orderNumber: order.orderNumber,
        customer: { name: order.customerName, email: order.customerEmail, phone: order.customerPhone },
        address: order.addresses[0],
        itemCount: order.items.reduce((n, i) => n + i.quantity, 0),
        expiresAt,
      };
    });
    if (plan.kind === "done") return plan.view;

    const adapter = this.provider(plan.provider);
    let result;
    try {
      result = await adapter.initiate({
        paymentId: plan.payment.id,
        orderNumber: plan.orderNumber,
        amountPaisa: toPaisa(plan.payment.amount),
        currency: "BDT",
        customer: plan.customer,
        attempt: plan.payment.attempt,
        itemCount: plan.itemCount,
        address: plan.address
          ? {
              fullName: plan.address.fullName,
              phone: plan.address.phone,
              addressLine: plan.address.addressLine,
              upazila: plan.address.upazila,
              district: plan.address.district,
              division: plan.address.division,
              postalCode: plan.address.postalCode,
            }
          : undefined,
      });
    } catch (err) {
      if (err instanceof ProviderUnavailableError) throw methodUnavailable(plan.provider.toLowerCase(), err.reason);
      this.logger.error({ provider: plan.provider, err: err instanceof Error ? err.message : String(err) }, "payment initiation failed");
      throw new AppError(HttpStatus.BAD_GATEWAY, "PAYMENT_PROVIDER_ERROR", "পেমেন্ট গেটওয়েতে সংযোগ করা যায়নি। একটু পরে আবার চেষ্টা করুন।");
    }
    await this.prisma.payment.update({
      where: { id: plan.payment.id },
      data: { providerReference: result.providerRef ?? null, redirectUrl: result.redirectUrl ?? null, expiresAt: plan.expiresAt },
    });
    return {
      orderNumber: plan.orderNumber,
      provider: plan.provider,
      status: result.status,
      ...(result.redirectUrl ? { redirectUrl: result.redirectUrl } : {}),
    };
  }

  // ───────────── webhooks ─────────────

  /**
   * Verifies, stores (idempotently by provider event id) and applies a provider webhook.
   * Invalid signatures are recorded with signatureValid=false and rejected (400 WEBHOOK_INVALID).
   */
  async handleWebhook(
    code: PaymentProviderCode,
    req: { headers: Record<string, string | string[] | undefined>; rawBody: string },
  ): Promise<{ received: true; duplicate: boolean; status?: PaymentStatusValue }> {
    const adapter = this.provider(code);
    let event: VerifiedWebhookEvent;
    try {
      event = await adapter.verifyWebhook(req);
    } catch (err) {
      if (!(err instanceof WebhookVerificationError || err instanceof ProviderUnavailableError)) {
        // Provider unreachable while confirming (e.g. validation API down): not a forgery; ask the provider to retry.
        this.logger.error({ provider: code, err: err instanceof Error ? err.message : String(err) }, "webhook confirmation failed");
        throw new AppError(HttpStatus.SERVICE_UNAVAILABLE, "SERVICE_UNAVAILABLE", "সাময়িক সমস্যা। পরে আবার চেষ্টা করুন।");
      }
      const reason =
        err instanceof WebhookVerificationError || err instanceof ProviderUnavailableError ? err.message : "verification error";
      await this.prisma.paymentEvent
        .create({
          data: {
            provider: code,
            providerEventId: `unverified_${randomUUID()}`,
            type: "unverified",
            signatureValid: false,
            payload: {
              reason,
              size: req.rawBody.length,
              // Sandbox-only raw body (set by the adapter only in sandbox mode) for offline signature replay.
              ...(err instanceof WebhookVerificationError && err.context.diagnosticBody !== undefined
                ? { sandboxRawBody: err.context.diagnosticBody }
                : {}),
            } as Prisma.InputJsonValue,
            processingError: reason.slice(0, 1000),
          },
        })
        .catch((e: unknown) => this.logger.warn({ err: e }, "could not record rejected webhook"));
      this.logger.warn({ provider: code, reason }, "payment webhook rejected");
      if (code === "SSLCOMMERZ" && err instanceof WebhookVerificationError && err.context.providerRef) {
        await this.settleAfterRejectedIpn(err.context.providerRef);
      }
      throw new AppError(HttpStatus.BAD_REQUEST, "WEBHOOK_INVALID", "অবৈধ ওয়েবহুক।");
    }
    return this.applyVerifiedEvent(code, event);
  }

  async applyVerifiedEvent(
    code: PaymentProviderCode,
    event: VerifiedWebhookEvent,
    source: PaymentTransitionSource = "WEBHOOK",
    actorId: string | null = null,
  ): Promise<{ received: true; duplicate: boolean; status?: PaymentStatusValue }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const stored = await tx.paymentEvent.create({
          data: {
            provider: code,
            providerEventId: event.eventId,
            type: event.type.slice(0, 120),
            signatureValid: true,
            payload: event.payload as Prisma.InputJsonValue,
          },
        });
        const payment = await this.findPaymentForEvent(tx, code, event);
        if (!payment) {
          await tx.paymentEvent.update({
            where: { id: stored.id },
            data: { processedAt: new Date(), processingError: "PAYMENT_NOT_FOUND" },
          });
          return { received: true as const, duplicate: false };
        }
        if (event.meta) await this.mergeProviderData(tx, payment.id, { lastProviderFacts: event.meta });
        const outcome = await this.applyProviderStatus(tx, payment.id, event.status, source, event.amountPaisa, actorId);
        await tx.paymentEvent.update({
          where: { id: stored.id },
          data: { paymentId: payment.id, processedAt: new Date(), processingError: outcome.note ?? null },
        });
        return { received: true as const, duplicate: false, status: outcome.status };
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        // The same provider event was already stored (and applied) once.
        return { received: true, duplicate: true };
      }
      throw err;
    }
  }

  /**
   * The provider reference (confirmed by the provider: signed event or server-side query) is authoritative.
   * A payment id carried alongside (e.g. SSLCommerz value_a) must agree with it, otherwise nothing is applied,
   * so a genuine cheap transaction cannot be replayed against another payment.
   */
  private async findPaymentForEvent(tx: Tx, code: PaymentProviderCode, event: VerifiedWebhookEvent) {
    if (event.providerRef) {
      const p = await tx.payment.findUnique({
        where: { provider_providerReference: { provider: code as PaymentProviderEnum, providerReference: event.providerRef } },
      });
      if (!p) return null;
      if (event.paymentId && event.paymentId !== p.id) return null;
      return p;
    }
    if (event.paymentId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(event.paymentId)) {
      const p = await tx.payment.findUnique({ where: { id: event.paymentId } });
      if (p && p.provider === code) return p;
    }
    return null;
  }

  /** Merges non-secret provider facts into Payment.providerData (shallow). */
  private async mergeProviderData(tx: Tx, paymentId: string, patch: Record<string, unknown>): Promise<void> {
    const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, select: { providerData: true } });
    const prev = (p.providerData && typeof p.providerData === "object" && !Array.isArray(p.providerData) ? p.providerData : {}) as Record<
      string,
      unknown
    >;
    const facts = {
      ...((prev.lastProviderFacts as Record<string, unknown>) ?? {}),
      ...((patch.lastProviderFacts as Record<string, unknown>) ?? {}),
    };
    // Keep bankTranId/valId at top level for refunds.
    const top: Record<string, unknown> = {};
    for (const k of ["valId", "bankTranId", "riskLevel"]) if (facts[k] !== undefined && facts[k] !== null) top[k] = facts[k];
    await tx.payment.update({
      where: { id: paymentId },
      data: { providerData: { ...prev, ...patch, lastProviderFacts: facts, ...top } as Prisma.InputJsonValue },
    });
  }

  /**
   * Applies a provider-reported status (webhook / status fetch / COD collection) to a payment and its order.
   * - Disallowed transitions are ignored and reported as a note (e.g. a late FAILED after PAID).
   * - PAID requires the reported amount (when given) to equal the payment amount.
   * - PAID on a PENDING_PAYMENT order confirms it; PAID on a CANCELLED order creates a PENDING refund for staff.
   */
  async applyProviderStatus(
    tx: Tx,
    paymentId: string,
    reported: PaymentStatusValue,
    source: PaymentTransitionSource,
    amountPaisa?: number,
    actorId?: string | null,
  ): Promise<{ status: PaymentStatusValue; changed: boolean; note?: string }> {
    await lockPayment(tx, paymentId);
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const from = payment.status as PaymentStatusValue;
    if (from === reported) return { status: from, changed: false, note: "NO_CHANGE" };
    if (!sourceMayApply(reported, source)) return { status: from, changed: false, note: `SOURCE_NOT_ALLOWED:${source}` };
    if (!canTransitionPayment(from, reported)) return { status: from, changed: false, note: `IGNORED_TRANSITION:${from}->${reported}` };
    if (reported === "PAID" && amountPaisa !== undefined && amountPaisa !== toPaisa(payment.amount)) {
      return { status: from, changed: false, note: `AMOUNT_MISMATCH:${amountPaisa}` };
    }

    const stamp = PAYMENT_TIMESTAMP[reported];
    await tx.payment.update({
      where: { id: paymentId },
      data: {
        status: reported as PaymentStatus,
        ...(stamp ? { [stamp]: new Date() } : {}),
        ...(reported === "FAILED" ? { failureCode: source, failureMessage: "প্রোভাইডার পেমেন্টটি ব্যর্থ জানিয়েছে" } : {}),
      },
    });

    await lockOrder(tx, payment.orderId);
    const order = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId } });
    await tx.order.update({ where: { id: order.id }, data: { paymentStatus: reported as PaymentStatus } });
    let note: string | undefined;
    if (reported === "PAID") {
      if (order.status === "PENDING_PAYMENT") {
        await transitionOrder(tx, order, "CONFIRMED", {
          actorId: actorId ?? null,
          note:
            source === "MANUAL_VERIFY"
              ? "পেমেন্ট যাচাই করা হয়েছে (সেন্ড মানি, স্টাফ নিশ্চিত করেছেন)"
              : "পেমেন্ট সম্পন্ন হয়েছে (প্রোভাইডার যাচাইকৃত)",
        });
      } else if (order.status === "CANCELLED") {
        await tx.refund.create({
          data: {
            orderId: order.id,
            paymentId,
            amount: payment.amount,
            reason: "বাতিল অর্ডারে পেমেন্ট এসেছে: ফেরত দিতে হবে (PAID_AFTER_CANCEL)",
            status: "PENDING",
          },
        });
        note = "PAID_AFTER_CANCEL_REFUND_PENDING";
      }
    }
    return { status: reported, changed: true, note };
  }

  // ───────────── status / reconciliation ─────────────

  /**
   * Server-side status check: for a PENDING non-COD payment the provider is asked directly
   * (STATUS_FETCH, a verified source). Provider errors leave the local status unchanged.
   */
  async refreshFromProvider(paymentId: string): Promise<void> {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.provider === "COD" || payment.status !== "PENDING" || !payment.providerReference) return;
    const adapter = this.provider(payment.provider as PaymentProviderCode);
    if (!adapter.availability().enabled) return;
    try {
      const remote = await adapter.fetchStatus(payment.id, payment.providerReference);
      if (remote.status !== "PENDING")
        await this.applyFetched(payment.provider as PaymentProviderCode, payment.id, payment.providerReference, remote);
    } catch (err) {
      this.logger.warn({ paymentId, err: err instanceof Error ? err.message : String(err) }, "status fetch failed");
    }
  }

  /** Last server-side settle attempt per tran_id after a rejected IPN (see settleAfterRejectedIpn). */
  private readonly rejectedIpnSettles = new Map<string, number>();
  static readonly REJECTED_IPN_SETTLE_INTERVAL_MS = 60_000;

  /**
   * Safety net for an IPN whose signature did not verify (PAYMENTS.md, Security notes). Nothing from the body is
   * trusted except our own tran_id, used only to pick the payment. If that payment exists and is PENDING, run the same
   * server-side confirmation as the browser return without a val_id: the transaction query by OUR tran_id, then the
   * validation API. Throttled to one outbound check per tran_id per minute (per instance), and only for existing
   * PENDING payments, so forged IPNs cannot cause unbounded gateway calls. Never throws.
   */
  async settleAfterRejectedIpn(tranId: string, now = Date.now()): Promise<"settled-check" | "throttled" | "skipped"> {
    try {
      if (!/^[A-Za-z0-9-]{4,30}$/.test(tranId)) return "skipped";
      const last = this.rejectedIpnSettles.get(tranId);
      if (last !== undefined && now - last < PaymentsService.REJECTED_IPN_SETTLE_INTERVAL_MS) return "throttled";
      const payment = await this.prisma.payment.findUnique({
        where: { provider_providerReference: { provider: "SSLCOMMERZ", providerReference: tranId } },
        select: { status: true },
      });
      if (!payment || payment.status !== "PENDING") return "skipped";
      if (this.rejectedIpnSettles.size > 10_000) {
        for (const [k, t] of this.rejectedIpnSettles)
          if (now - t >= PaymentsService.REJECTED_IPN_SETTLE_INTERVAL_MS) this.rejectedIpnSettles.delete(k);
      }
      this.rejectedIpnSettles.set(tranId, now);
      await this.confirmSslcommerzReturn(tranId, undefined);
      return "settled-check";
    } catch (err) {
      this.logger.warn({ tranId, err: err instanceof Error ? err.message : String(err) }, "settle after rejected IPN failed");
      return "skipped";
    }
  }

  /**
   * SSLCommerz browser return (success/fail/cancel). Only `tran_id` and `val_id` are read from the POST;
   * status/amount fields in it are ignored. Confirmation is the server-side validation API (val_id) or the
   * transaction query (tran_id). Returns the order number to redirect to, or null for an unknown tran_id.
   */
  async confirmSslcommerzReturn(tranId: string, valId: string | undefined): Promise<string | null> {
    if (!/^[A-Za-z0-9-]{4,30}$/.test(tranId)) return null;
    const payment = await this.prisma.payment.findUnique({
      where: { provider_providerReference: { provider: "SSLCOMMERZ", providerReference: tranId } },
      include: { order: { select: { orderNumber: true } } },
    });
    if (!payment) return null;
    if (payment.status !== "PENDING") return payment.order.orderNumber;
    const adapter = this.provider("SSLCOMMERZ") as SslcommerzPaymentProvider;
    try {
      if (valId && /^[A-Za-z0-9_-]{4,100}$/.test(valId)) {
        const v = await adapter.validate(valId, tranId);
        await this.applyFetched("SSLCOMMERZ", payment.id, tranId, {
          status: v.status,
          amountPaisa: v.amountPaisa,
          raw: v.raw,
          meta: { ...v.meta, note: v.note ?? null },
          // Only a confirmed outcome gets the shared id; an unconfirmed lookup must not block the later IPN.
          eventId: v.status === "PAID" || v.status === "AUTHORIZED" ? `val:${valId}` : undefined,
        });
      } else {
        await this.refreshFromProvider(payment.id);
      }
    } catch (err) {
      this.logger.warn({ tranId, err: err instanceof Error ? err.message : String(err) }, "SSLCommerz return confirmation failed");
    }
    return payment.order.orderNumber;
  }

  /** Stores a status-fetch result as an idempotent PaymentEvent (same id as the matching IPN) and applies it. */
  private async applyFetched(
    code: PaymentProviderCode,
    paymentId: string,
    providerRef: string,
    remote: FetchStatusResult,
    actorId: string | null = null,
  ) {
    return this.applyVerifiedEvent(
      code,
      {
        eventId: remote.eventId ?? `fetch:${randomUUID()}`,
        type: "status_fetch",
        providerRef,
        paymentId,
        status: remote.status,
        amountPaisa: remote.amountPaisa,
        payload: remote.raw ?? null,
        meta: remote.meta,
      },
      "STATUS_FETCH",
      actorId,
    );
  }

  /**
   * Admin reconciliation: compare provider and local status; store the result; apply only verified moves.
   * `acceptRisk`: staff reviewed a transaction the provider flagged as risky (SSLCommerz risk_level=1) and accept it;
   * the provider is still asked again and must report it valid with the right amount.
   */
  async reconcile(paymentId: string, actorId: string, opts: { acceptRisk?: boolean } = {}) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new AppError(HttpStatus.NOT_FOUND, "NOT_FOUND", "পেমেন্ট পাওয়া যায়নি।");
    const adapter = this.provider(payment.provider as PaymentProviderCode);
    const checkedAt = new Date().toISOString();
    let remote: { status: PaymentStatusValue | "UNKNOWN"; amountPaisa?: number; error?: string };
    let fetched: FetchStatusResult | null = null;
    if (payment.provider === "COD") remote = { status: "UNKNOWN", error: "COD has no remote ledger; compare with courier cash reports" };
    else if (isManualWalletProvider(payment.provider))
      remote = { status: "UNKNOWN", error: "Manual wallet payment: check the TrxID in the wallet app, then verify the proof" };
    else {
      try {
        const r = await adapter.fetchStatus(payment.id, payment.providerReference, { acceptRisk: opts.acceptRisk });
        fetched = r;
        remote = { status: r.status, ...(r.amountPaisa !== undefined ? { amountPaisa: r.amountPaisa } : {}) };
      } catch (err) {
        remote = { status: "UNKNOWN", error: err instanceof Error ? err.message : String(err) };
      }
    }
    const local = payment.status as PaymentStatusValue;
    let applied: { status: PaymentStatusValue; changed: boolean; note?: string } | null = null;
    if (remote.status !== "UNKNOWN" && remote.status !== local && fetched) {
      const r = await this.applyFetched(
        payment.provider as PaymentProviderCode,
        payment.id,
        payment.providerReference ?? "",
        {
          ...fetched,
          // A risk acceptance is a new staff decision: do not collapse it into the earlier (held) event.
          eventId: opts.acceptRisk && fetched.eventId ? `${fetched.eventId}:accepted` : fetched.eventId,
        },
        actorId,
      );
      applied = { status: r.status ?? local, changed: !r.duplicate && r.status !== local };
    }
    const refunds = await this.refreshPendingRefunds(payment.id);
    const record = {
      checkedAt,
      local,
      remote: {
        status: remote.status,
        ...(remote.amountPaisa !== undefined ? { amount: paisaToTaka(remote.amountPaisa) } : {}),
        ...(remote.error ? { error: remote.error } : {}),
      },
      match: remote.status === local,
      applied,
      ...(opts.acceptRisk ? { acceptRisk: true } : {}),
      refunds,
      actorId,
    };
    const fresh = await this.prisma.payment.findUniqueOrThrow({ where: { id: payment.id }, select: { providerData: true } });
    const prev = (
      fresh.providerData && typeof fresh.providerData === "object" && !Array.isArray(fresh.providerData) ? fresh.providerData : {}
    ) as Record<string, unknown>;
    const history = Array.isArray(prev.reconciliations) ? (prev.reconciliations as unknown[]).slice(-19) : [];
    await this.prisma.payment.update({
      where: { id: payment.id },
      data: { providerData: { ...prev, reconciliations: [...history, record] } as Prisma.InputJsonValue },
    });
    return record;
  }

  // ───────────── refunds ─────────────

  /**
   * Creates a refund in `tx` after validating the amount against what was paid and what is already
   * refunded or pending. COD refunds are manual records (SUCCEEDED at once: staff returned the cash
   * outside the system). Provider refunds stay PENDING until `executeRefund` runs after commit.
   */
  async createRefund(tx: Tx, input: { orderId: string; paymentId: string; amountPaisa: number; reason: string; actorId: string | null }) {
    await lockPayment(tx, input.paymentId);
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: input.paymentId }, include: { refunds: true } });
    if (payment.orderId !== input.orderId) throw new AppError(HttpStatus.NOT_FOUND, "NOT_FOUND", "পেমেন্ট পাওয়া যায়নি।");
    if (payment.status !== "PAID" && payment.status !== "PARTIALLY_REFUNDED") {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, "REFUND_INVALID", "পরিশোধিত নয় এমন পেমেন্ট ফেরত দেওয়া যায় না।", {
        details: { paymentStatus: payment.status },
      });
    }
    const paid = toPaisa(payment.amount);
    const committed = payment.refunds.filter((r) => r.status !== "FAILED").reduce((s, r) => s + toPaisa(r.amount), 0);
    if (!Number.isSafeInteger(input.amountPaisa) || input.amountPaisa <= 0 || committed + input.amountPaisa > paid) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, "REFUND_INVALID", "ফেরতের পরিমাণ পরিশোধিত অর্থের বেশি হতে পারে না।", {
        fieldErrors: { amount: `max ${paisaToTaka(Math.max(paid - committed, 0))}` },
        details: { paid: paisaToTaka(paid), alreadyRefundedOrPending: paisaToTaka(committed) },
      });
    }
    // Cash and manual wallets are returned by staff outside the system (cash / send money back) and recorded here.
    const manual = payment.provider === "COD" || isManualWalletProvider(payment.provider);
    const refund = await tx.refund.create({
      data: {
        orderId: input.orderId,
        paymentId: payment.id,
        amount: paisaToDecimalString(input.amountPaisa),
        reason: input.reason.slice(0, 500),
        status: manual ? "SUCCEEDED" : "PENDING",
        actorId: input.actorId,
        processedAt: manual ? new Date() : null,
      },
    });
    if (manual) await this.applyRefundSucceeded(tx, payment.id, input.amountPaisa);
    return refund;
  }

  private async applyRefundSucceeded(tx: Tx, paymentId: string, amountPaisa: number) {
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const paid = toPaisa(payment.amount);
    const already = toPaisa(payment.refundedAmount);
    const next = statusAfterRefund(paid, already, amountPaisa);
    await tx.payment.update({
      where: { id: paymentId },
      data: { status: next, refundedAmount: paisaToDecimalString(already + amountPaisa) },
    });
    await tx.order.update({ where: { id: payment.orderId }, data: { paymentStatus: next } });
  }

  /** Calls the provider for a PENDING refund (outside any DB transaction) and records the result. */
  async executeRefund(refundId: string): Promise<{ status: string }> {
    const refund = await this.prisma.refund.findUnique({ where: { id: refundId }, include: { payment: true } });
    if (!refund || !refund.payment) return { status: "NOT_FOUND" };
    if (refund.status !== "PENDING") return { status: refund.status };
    const payment = refund.payment;
    const adapter = this.provider(payment.provider as PaymentProviderCode);
    let result: RefundResult;
    try {
      result = await adapter.refund({
        paymentId: payment.id,
        providerRef: payment.providerReference,
        amountPaisa: toPaisa(refund.amount),
        reason: refund.reason,
        refundId: refund.id,
        providerData: payment.providerData,
      });
    } catch (err) {
      this.logger.error({ refundId, err: err instanceof Error ? err.message : String(err) }, "provider refund failed");
      result = { status: "FAILED" };
    }
    if (result.error) this.logger.warn({ refundId, error: result.error }, "provider refund rejected");
    return this.finalizeRefund(refundId, payment.id, toPaisa(refund.amount), result);
  }

  /** Asks the provider about refunds it accepted asynchronously (SSLCommerz). Returns their current statuses. */
  async refreshPendingRefunds(paymentId: string): Promise<Array<{ id: string; status: string }>> {
    const pending = await this.prisma.refund.findMany({
      where: { paymentId, status: "PENDING", providerRefundId: { not: null } },
      include: { payment: true },
    });
    const out: Array<{ id: string; status: string }> = [];
    for (const r of pending) {
      const adapter = this.provider(r.payment!.provider as PaymentProviderCode);
      if (!adapter.refundStatus) continue;
      try {
        const res = await adapter.refundStatus(r.providerRefundId as string);
        out.push({ id: r.id, ...(await this.finalizeRefund(r.id, paymentId, toPaisa(r.amount), res)) });
      } catch (err) {
        this.logger.warn({ refundId: r.id, err: err instanceof Error ? err.message : String(err) }, "refund status query failed");
        out.push({ id: r.id, status: "PENDING" });
      }
    }
    return out;
  }

  private async finalizeRefund(
    refundId: string,
    paymentId: string,
    amountPaisa: number,
    result: RefundResult,
  ): Promise<{ status: string }> {
    if (result.status === "PENDING") {
      if (result.providerRefundId)
        await this.prisma.refund.update({ where: { id: refundId }, data: { providerRefundId: result.providerRefundId } });
      return { status: "PENDING" };
    }
    await this.prisma.$transaction(async (tx) => {
      await lockPayment(tx, paymentId);
      const { count } = await tx.refund.updateMany({
        where: { id: refundId, status: "PENDING" },
        data: {
          status: result.status,
          ...(result.providerRefundId ? { providerRefundId: result.providerRefundId } : {}),
          processedAt: new Date(),
        },
      });
      if (count === 1 && result.status === "SUCCEEDED") await this.applyRefundSucceeded(tx, paymentId, amountPaisa);
    });
    return { status: result.status };
  }

  /** Cancels open (not yet paid) payments of an order. */
  async cancelOpenPayments(tx: Tx, orderId: string): Promise<void> {
    await tx.payment.updateMany({ where: { orderId, status: { in: ["PENDING", "FAILED", "AUTHORIZED"] } }, data: { status: "CANCELLED" } });
  }

  // ───────────── admin list ─────────────

  async adminList(q: {
    page: number;
    pageSize: number;
    status?: PaymentStatus;
    provider?: PaymentProviderEnum;
    orderNumber?: string;
    from?: Date;
    to?: Date;
  }) {
    const where: Prisma.PaymentWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.provider ? { provider: q.provider } : {}),
      ...(q.orderNumber ? { order: { orderNumber: q.orderNumber.trim().toUpperCase() } } : {}),
      ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        include: {
          order: { select: { orderNumber: true, status: true, customerName: true } },
          _count: { select: { events: true, refunds: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.payment.count({ where }),
    ]);
    return {
      items: rows.map((p) => ({
        id: p.id,
        orderNumber: p.order.orderNumber,
        orderStatus: p.order.status,
        customerName: p.order.customerName,
        provider: p.provider,
        status: p.status,
        amount: paisaToTaka(toPaisa(p.amount)),
        refundedAmount: paisaToTaka(toPaisa(p.refundedAmount)),
        attempt: p.attempt,
        providerReference: p.providerReference,
        failureCode: p.failureCode,
        paidAt: p.paidAt?.toISOString() ?? null,
        createdAt: p.createdAt.toISOString(),
        events: p._count.events,
        refunds: p._count.refunds,
      })),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  async adminEvents(paymentId: string) {
    const events = await this.prisma.paymentEvent.findMany({ where: { paymentId }, orderBy: { receivedAt: "asc" } });
    return events.map((e) => ({
      id: e.id,
      providerEventId: e.providerEventId,
      type: e.type,
      signatureValid: e.signatureValid,
      processedAt: e.processedAt?.toISOString() ?? null,
      processingError: e.processingError,
      receivedAt: e.receivedAt.toISOString(),
    }));
  }
}
