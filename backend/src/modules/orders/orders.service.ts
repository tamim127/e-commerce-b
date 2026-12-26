import { HttpStatus, Inject, Injectable, Logger } from "@nestjs/common";
import type { Request } from "express";
import { AppError, type AuthenticatedUser } from "../../common/contracts";
import { RateLimitService } from "../../common/rate-limit.service";
import type { AuthRateLimiter } from "../auth/rate-limiter";
import { readIntSetting } from "../settings/setting-reader";
import { appConfig, type AppConfig } from "../../config/app.config";
import {
  Prisma,
  type PaymentProvider as PaymentProviderEnum,
  type PaymentWallet as PaymentWalletEnum,
} from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { CheckoutService, EMPTY_CART_ERROR, toQuoteView, type PricedCheckout } from "../checkout/checkout.service";
import { paisaToDecimalString, paisaToTaka, toPaisa } from "../checkout/domain/totals";
import type { CreateOrderDto, PaymentProofDto } from "../checkout/dto/checkout.dto";
import { CART_PORT, COMMERCE_PORT, type CartPort, type CommercePort, type StockLine } from "../checkout/ports";
import { MailService } from "../mail/mail.service";
import { normaliseProofInput, PaymentProofsService, type ProofInput } from "../payments/payment-proofs.service";
import { PaymentsService } from "../payments/payments.service";
import { isManualWalletProvider } from "../payments/providers/manual-wallet.provider";
import type { PaymentProviderCode } from "../payments/providers/payment-provider";
import { generateOrderNumber, normalizeOrderNumber, withUniqueOrderNumber } from "./domain/order-number";
import { initialOrderStatus, isOrderCancellable, isOrderCancellableByCustomer, type OrderStatusValue } from "./domain/order-state-machine";
import { newAccessToken } from "./domain/security";
import { findAccessibleOrder, LOOKUP_PATTERN, orderNotFound } from "./order-access";
import { INVOICE_SHOP_KEYS, shopFromSettings, toInvoiceView, type InvoiceShop, type InvoiceView } from "./order-invoice";
import { lockOrder, transitionOrder } from "./order-transitions";
import { orderInclude, toOrderView, toTrackingView, type OrderRow, type OrderView } from "./order-view";
import { shipmentInclude } from "../courier/domain/shipment-view";
import { ordersConfig, type OrdersConfig } from "./orders.config";

/** How long a send-money order may wait for staff to check the TrxID before it is released. */
export const PROOF_REVIEW_HOURS = 24;

/** Default for the `orderMaxOpenPerPhone` business setting (also the registry default). */
export const DEFAULT_MAX_OPEN_ORDERS_PER_PHONE = 3;

const proofRequired = () =>
  new AppError(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", "পেমেন্ট করার পর আপনার নম্বর ও TrxID দিন।", {
    fieldErrors: { "proof.senderNumber": "আপনার নম্বর লিখুন।", "proof.trxId": "TrxID লিখুন।" },
  });

const advanceRequired = (shippingPaisa: number) =>
  new AppError(
    HttpStatus.BAD_REQUEST,
    "ADVANCE_REQUIRED",
    `ক্যাশ অন ডেলিভারিতে ডেলিভারি চার্জ ৳${paisaToTaka(shippingPaisa)} আগে বিকাশ/নগদ/রকেটে পাঠিয়ে TrxID দিন।`,
    {
      fieldErrors: { "proof.trxId": "ডেলিভারি চার্জ পাঠিয়ে TrxID দিন।" },
      details: { advanceAmount: paisaToTaka(shippingPaisa) },
    },
  );

export interface OrderCreatedView extends OrderView {
  /** Guest orders only, returned ONCE: send as `X-Order-Token` to read the order / payment status later. */
  accessToken?: string;
  /** "PAY": call `POST /payments/initiate` next. null: nothing to do (COD). */
  nextAction: "PAY" | null;
}

const isOrderNumberCollision = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002" && JSON.stringify(err.meta ?? {}).includes("order_number");

function stockLines(
  lines: Array<{ productId: string | null; variantId: string | null; quantity: number; campaignId?: string | null }>,
): StockLine[] {
  return lines
    .filter((l) => l.productId && l.quantity > 0)
    .map((l) => ({ productId: l.productId as string, variantId: l.variantId, quantity: l.quantity, campaignId: l.campaignId ?? null }));
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);
  /** Order ATTEMPTS per phone and per email (counted before any work is done; the per-IP cap is a route throttle). */
  private readonly phoneLimiter: AuthRateLimiter;
  private readonly emailLimiter: AuthRateLimiter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly checkout: CheckoutService,
    private readonly payments: PaymentsService,
    private readonly proofs: PaymentProofsService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    @Inject(COMMERCE_PORT) private readonly commerce: CommercePort,
    @Inject(CART_PORT) private readonly cart: CartPort,
    @Inject(ordersConfig.KEY) private readonly cfg: OrdersConfig,
    @Inject(appConfig.KEY) private readonly app: AppConfig,
    rateLimits: RateLimitService,
  ) {
    this.phoneLimiter = rateLimits.create("orders-phone", cfg.contactLimit, cfg.contactWindowMs);
    this.emailLimiter = rateLimits.create("orders-email", cfg.contactLimit, cfg.contactWindowMs);
  }

  // ───────────── create ─────────────

  /**
   * Places an order from the server cart in ONE transaction: re-price from the DB, revalidate the coupon
   * (row lock + limits), decrement stock (conditional), write order + item/address snapshots + status
   * history + coupon redemption + payment record, clear the cart. Email is sent after commit.
   */
  async place(dto: CreateOrderDto, req: Request, user: AuthenticatedUser | undefined): Promise<OrderCreatedView> {
    const provider = await this.payments.resolveForCheckout(dto.paymentMethod);
    // bKash / Nagad / Rocket "send money": the order carries the customer's TrxID and waits for staff to verify it.
    const fullWallet = this.proofs.walletFor(provider);
    let fullProof: { input: ProofInput; receiver: string } | null = null;
    if (fullWallet) {
      if (!dto.proof) throw proofRequired();
      fullProof = { input: normaliseProofInput(dto.proof), receiver: await this.proofs.receiverFor(fullWallet) };
      await this.proofs.assertTrxFree(this.prisma, fullWallet, fullProof.input.trxId);
    }
    // Cash on delivery with the delivery charge paid in advance (Settings -> Payments), when a wallet number exists.
    const advanceOn = provider === "COD" && (await this.proofs.codAdvanceActive());
    const email = (dto.customer.email ?? user?.email ?? "").trim().toLowerCase();
    if (!email) {
      throw new AppError(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", "সঠিক ইমেইল ঠিকানা লিখুন", {
        fieldErrors: { "customer.email": "সঠিক ইমেইল ঠিকানা লিখুন" },
      });
    }
    await this.enforceContactLimits(dto.customer.phone, email);
    const cart = await this.cart.getCart(req);
    if (!cart || (cart.lines.length === 0 && cart.issues.length === 0)) throw EMPTY_CART_ERROR();
    if (cart.issues.length > 0) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, "CART_INVALID", "কার্টের কিছু পণ্য এখন কেনা যাচ্ছে না। কার্ট আপডেট করুন।", {
        details: { lines: cart.issues },
      });
    }
    const userId = user?.id ?? null;
    const guestToken = userId ? null : newAccessToken();
    const at = new Date();

    const order = await withUniqueOrderNumber(
      () => generateOrderNumber(at, this.cfg.orderNumberPrefix),
      (orderNumber) =>
        this.prisma.$transaction(
          async (tx) => {
            // Serialises concurrent orders of one phone, so the open-order cap cannot be beaten by parallel requests.
            await this.assertOpenOrderCap(tx, dto.customer.phone);
            const priced = await this.checkout.price(
              {
                lines: cart.lines,
                couponCode: dto.couponCode ?? cart.couponCode,
                shippingMethod: dto.shippingMethodId,
                division: dto.shippingAddress.division,
                district: dto.shippingAddress.district,
                userId,
                at,
              },
              tx,
            );
            this.assertPlaceable(priced, dto);
            const lines = priced.lines;
            // The advance covers the delivery charge only; free delivery or pickup means nothing to send in advance.
            let advanceProof: { input: ProofInput; receiver: string; wallet: PaymentWalletEnum } | null = null;
            if (advanceOn && priced.totals.shippingPaisa > 0) {
              const choice = dto.proof?.wallet?.toUpperCase();
              if (!dto.proof || !choice || !["BKASH", "NAGAD", "ROCKET"].includes(choice))
                throw advanceRequired(priced.totals.shippingPaisa);
              const wallet = choice as PaymentWalletEnum;
              const input = normaliseProofInput(dto.proof);
              advanceProof = { input, wallet, receiver: await this.proofs.receiverFor(wallet) };
            }

            const created = await tx.order.create({
              data: {
                orderNumber,
                userId,
                status: initialOrderStatus(provider),
                paymentStatus: "PENDING",
                paymentProvider: provider as PaymentProviderEnum,
                customerName: dto.customer.fullName,
                customerEmail: email,
                customerPhone: dto.customer.phone,
                shippingMethodId: priced.shipping.methodId,
                shippingMethodCode: priced.shipping.code,
                shippingMethodName: priced.shipping.name,
                subtotal: paisaToDecimalString(priced.totals.subtotalPaisa),
                discountTotal: paisaToDecimalString(priced.totals.discountPaisa),
                shippingTotal: paisaToDecimalString(priced.totals.shippingPaisa),
                taxTotal: paisaToDecimalString(priced.totals.taxPaisa),
                grandTotal: paisaToDecimalString(priced.totals.totalPaisa),
                couponId: priced.coupon?.ok ? (priced.coupon.couponId ?? null) : null,
                couponCode: priced.coupon?.ok ? (priced.coupon.code ?? null) : null,
                note: dto.note ?? null,
                guestAccessTokenHash: guestToken?.hash ?? null,
                placedAt: at,
                confirmedAt: provider === "COD" ? at : null,
                ip: req.ip?.slice(0, 64) ?? null,
                userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].slice(0, 512) : null,
                items: {
                  create: lines.map((l) => ({
                    productId: l.productId,
                    variantId: l.variantId,
                    productName: l.snapshot.productName,
                    productSlug: l.snapshot.productSlug,
                    sku: l.snapshot.sku,
                    variantLabel: l.snapshot.variantLabel,
                    options: (l.snapshot.options ?? undefined) as Prisma.InputJsonValue | undefined,
                    imageUrl: l.snapshot.imageUrl,
                    unitPrice: paisaToDecimalString(l.unitPricePaisa),
                    quantity: l.quantity,
                    lineTotal: paisaToDecimalString(l.lineTotalPaisa),
                    campaignId: l.campaignId,
                  })),
                },
                addresses: {
                  create: [
                    { type: "SHIPPING" as const, ...dto.shippingAddress, email, postalCode: dto.shippingAddress.postalCode ?? null },
                    ...(dto.billingAddress
                      ? [{ type: "BILLING" as const, ...dto.billingAddress, email, postalCode: dto.billingAddress.postalCode ?? null }]
                      : []),
                  ],
                },
                statusHistory: {
                  create: [
                    {
                      fromStatus: null,
                      toStatus: initialOrderStatus(provider),
                      note:
                        provider === "COD"
                          ? advanceProof
                            ? "অর্ডার গ্রহণ করা হয়েছে (ক্যাশ অন ডেলিভারি, ডেলিভারি চার্জ অগ্রিম যাচাইয়ের অপেক্ষায়)"
                            : "অর্ডার গ্রহণ করা হয়েছে (ক্যাশ অন ডেলিভারি)"
                          : fullProof
                            ? "অর্ডার গ্রহণ করা হয়েছে, পেমেন্ট যাচাইয়ের অপেক্ষায়"
                            : "অর্ডার গ্রহণ করা হয়েছে, পেমেন্টের অপেক্ষায়",
                      actorId: userId,
                      createdAt: at,
                    },
                  ],
                },
                payments: {
                  create: [
                    {
                      provider: provider as PaymentProviderEnum,
                      status: "PENDING",
                      amount: paisaToDecimalString(priced.totals.totalPaisa),
                      attempt: 1,
                      expiresAt: provider === "COD" || fullProof ? null : new Date(at.getTime() + this.cfg.pendingTtlMinutes * 60_000),
                      ...(fullProof && fullWallet
                        ? {
                            providerReference: fullProof.input.trxId,
                            providerData: {
                              manual: true,
                              wallet: fullWallet,
                              senderNumber: fullProof.input.senderNumber,
                              receiverNumber: fullProof.receiver,
                              submittedAt: at.toISOString(),
                            } as Prisma.InputJsonValue,
                          }
                        : {}),
                    },
                  ],
                },
              },
              include: orderInclude,
            });

            if (fullProof && fullWallet) {
              await this.proofs.createInTx(tx, {
                orderId: created.id,
                paymentId: created.payments[0]?.id ?? null,
                purpose: "FULL_PAYMENT",
                wallet: fullWallet,
                amountPaisa: priced.totals.totalPaisa,
                receiver: fullProof.receiver,
                input: fullProof.input,
              });
            } else if (advanceProof) {
              await this.proofs.createInTx(tx, {
                orderId: created.id,
                paymentId: created.payments[0]?.id ?? null,
                purpose: "DELIVERY_ADVANCE",
                wallet: advanceProof.wallet,
                amountPaisa: priced.totals.shippingPaisa,
                receiver: advanceProof.receiver,
                input: advanceProof.input,
              });
            }

            await this.commerce.decrementForOrder(
              tx,
              lines.map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity, campaignId: l.campaignId })),
              { id: orderNumber, actorId: userId },
            );

            if (priced.coupon?.ok && priced.coupon.couponId) {
              // A04: atomic global + per-user limit re-check and the redemption row (422 COUPON_INVALID on a lost race).
              await this.commerce.redeemCoupon(tx, {
                couponId: priced.coupon.couponId,
                orderId: created.id,
                userId,
                amountPaisa: priced.totals.discountPaisa,
              });
            }
            await this.cart.clearCart(cart.cartId, tx);
            await this.audit.record(
              {
                actorId: userId,
                action: "order.create",
                entityType: "Order",
                entityId: created.id,
                metadata: { orderNumber, provider, total: paisaToTaka(priced.totals.totalPaisa), guest: !userId },
              },
              tx,
            );
            return created;
          },
          { timeout: 20_000, maxWait: 10_000 },
        ),
      isOrderNumberCollision,
    ).catch((err: unknown) => {
      // Two orders racing with the same TrxID: the unique index decides, the loser gets the friendly 409.
      PaymentProofsService.mapUniqueViolation(err);
      throw err;
    });

    await this.sendConfirmation(order);
    const orderWithProofs = await this.prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude });
    return {
      ...toOrderView(orderWithProofs),
      ...(guestToken ? { accessToken: guestToken.token } : {}),
      // Send-money orders need nothing more from the browser: the proof was sent with the order.
      nextAction: provider === "COD" || isManualWalletProvider(provider) ? null : "PAY",
    };
  }

  /** 429 when the same phone or email keeps submitting orders (bots, a competitor hoarding stock). */
  private async enforceContactLimits(phone: string, email: string): Promise<void> {
    for (const [limiter, key] of [
      [this.phoneLimiter, phone],
      [this.emailLimiter, email],
    ] as const) {
      const retryAfter = await limiter.hit(key);
      if (retryAfter > 0) {
        throw new AppError(
          HttpStatus.TOO_MANY_REQUESTS,
          "RATE_LIMITED",
          "এই নম্বর বা ইমেইল থেকে অনেকবার অর্ডারের চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
          {
            details: { retryAfter },
          },
        );
      }
    }
  }

  /**
   * Open (unconfirmed) orders one phone may hold: prepaid orders still waiting for payment and COD orders staff have not
   * moved to PROCESSING. Limit = business setting `orderMaxOpenPerPhone` (default 3). Runs inside the order transaction
   * under a per-phone advisory lock, so parallel requests are counted one after the other.
   */
  private async assertOpenOrderCap(tx: Prisma.TransactionClient, phone: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`order-open:${phone}`}))`;
    const max = (await readIntSetting(tx, "orderMaxOpenPerPhone")) ?? DEFAULT_MAX_OPEN_ORDERS_PER_PHONE;
    const open = await tx.order.count({
      where: {
        customerPhone: phone,
        OR: [{ status: "PENDING_PAYMENT" }, { status: "CONFIRMED", paymentProvider: "COD" }],
      },
    });
    if (open >= max) {
      throw new AppError(
        HttpStatus.TOO_MANY_REQUESTS,
        "ORDER_LIMIT_REACHED",
        "এই মোবাইল নম্বরে আগের কয়েকটি অর্ডার এখনও নিশ্চিত হয়নি। সেগুলো নিশ্চিত বা সম্পন্ন হওয়ার পর নতুন অর্ডার দিন, অথবা আমাদের সাপোর্টে যোগাযোগ করুন।",
        { details: { open, max } },
      );
    }
  }

  /**
   * Idempotent replay of POST /orders: the stored response has no access token (it is a bearer secret and is not kept in
   * `idempotency_keys`), so a guest order gets a NEW token and the old hash is replaced. The client of the first call that
   * received its token never replays; a client that lost the first response needs the new one.
   */
  async reissueRedactedGuestToken<T extends object>(result: T): Promise<T> {
    const r = result as { accessTokenRedacted?: boolean; orderNumber?: string; accessToken?: string };
    if (!r.accessTokenRedacted || !r.orderNumber) return result;
    const fresh = newAccessToken();
    const { count } = await this.prisma.order.updateMany({
      where: { orderNumber: r.orderNumber, userId: null, guestAccessTokenHash: { not: null } },
      data: { guestAccessTokenHash: fresh.hash },
    });
    const { accessTokenRedacted: _flag, ...rest } = r;
    void _flag;
    return (count === 1 ? { ...rest, accessToken: fresh.token } : rest) as unknown as T;
  }

  private assertPlaceable(priced: PricedCheckout, dto: CreateOrderDto): void {
    if (priced.lines.length === 0) throw EMPTY_CART_ERROR();
    const outOfStock = priced.lines.filter((l) => l.issue === "OUT_OF_STOCK");
    const invalid = priced.lines.filter((l) => l.issue && l.issue !== "OUT_OF_STOCK");
    if (invalid.length) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, "CART_INVALID", "কার্টের কিছু পণ্য এখন কেনা যাচ্ছে না। কার্ট আপডেট করুন।", {
        details: { lines: invalid.map((l) => ({ productId: l.productId, variantId: l.variantId, issue: l.issue })) },
      });
    }
    if (outOfStock.length) {
      throw new AppError(HttpStatus.CONFLICT, "OUT_OF_STOCK", "কিছু পণ্যের পর্যাপ্ত স্টক নেই।", {
        details: {
          lines: outOfStock.map((l) => ({ productId: l.productId, variantId: l.variantId, requested: l.quantity, available: l.available })),
        },
      });
    }
    if (priced.coupon && !priced.coupon.ok) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, "COUPON_INVALID", priced.coupon.message ?? "কুপনটি প্রযোজ্য নয়।", {
        fieldErrors: { couponCode: priced.coupon.message ?? "invalid" },
        details: { reason: priced.coupon.reason },
      });
    }
    if (dto.expectedTotal !== undefined && toPaisa(dto.expectedTotal) !== priced.totals.totalPaisa) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, "PRICE_CHANGED", "দাম বা চার্জ পরিবর্তিত হয়েছে। নতুন মোট দেখে আবার নিশ্চিত করুন।", {
        details: { quote: toQuoteView(priced) },
      });
    }
  }

  private async sendConfirmation(order: OrderRow): Promise<void> {
    try {
      await this.mail.send({
        to: order.customerEmail,
        template: "order-confirmation",
        data: {
          fullName: order.customerName,
          orderNumber: order.orderNumber,
          total: paisaToTaka(toPaisa(order.grandTotal)),
          items: order.items.map((i) => ({ name: i.productName, quantity: i.quantity, lineTotal: paisaToTaka(toPaisa(i.lineTotal)) })),
          paymentMethod: toOrderView(order).paymentMethod === "cod" ? "ক্যাশ অন ডেলিভারি" : order.paymentProvider,
          trackUrl: `${this.app.appUrl}/track-order`,
        },
      });
    } catch (err) {
      // The order is committed; a mail failure must not fail it (MailService records delivery failures itself).
      this.logger.error(
        { orderNumber: order.orderNumber, err: err instanceof Error ? err.message : String(err) },
        "order confirmation email failed",
      );
    }
  }

  // ───────────── customer ─────────────

  /**
   * Ownership rule for guest orders: a guest order is attached to an account only when the account's
   * email is VERIFIED and equals the order's customer email (case-insensitive). Runs on login and when
   * the customer lists their orders.
   */
  async claimGuestOrders(userId: string): Promise<number> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerifiedAt: true } });
    if (!user?.emailVerifiedAt) return 0;
    const { count } = await this.prisma.order.updateMany({
      where: { userId: null, customerEmail: user.email.toLowerCase() },
      data: { userId, guestAccessTokenHash: null },
    });
    if (count > 0)
      await this.audit.record({ actorId: userId, action: "order.claim_guest", entityType: "User", entityId: userId, metadata: { count } });
    return count;
  }

  async listMine(userId: string, page: number, pageSize: number) {
    await this.claimGuestOrders(userId);
    const where = { userId };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: orderInclude,
        orderBy: { placedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.order.count({ where }),
    ]);
    return { items: rows.map(toOrderView), total, page, pageSize };
  }

  async getMine(userId: string, orderNumber: string): Promise<OrderView> {
    const n = normalizeOrderNumber(orderNumber);
    if (!LOOKUP_PATTERN.test(n)) throw orderNotFound();
    const row = await this.prisma.order.findFirst({ where: { orderNumber: n, userId }, include: orderInclude });
    if (!row) throw orderNotFound();
    return toOrderView(row);
  }

  /** Owner session or guest token. */
  async getAccessible(orderNumber: string, user: AuthenticatedUser | undefined, token: string | undefined): Promise<OrderView> {
    return toOrderView(await findAccessibleOrder(this.prisma, orderNumber, user, token));
  }

  /**
   * Customer cancel (feature #17): the owner (session) or a guest holding the order token, only before processing
   * (PENDING_PAYMENT / CONFIRMED). Runs the full cancel flow in one transaction (restock, coupon release, open
   * payments cancelled, full refund recorded for a paid payment), then sends a Bengali confirmation mail (outbox).
   */
  async cancelByCustomer(
    orderNumber: string,
    user: AuthenticatedUser | undefined,
    token: string | undefined,
    reason: string | undefined,
  ): Promise<OrderView> {
    const order = await findAccessibleOrder(this.prisma, orderNumber, user, token);
    const why = reason?.trim() || "গ্রাহক বাতিল করেছেন";
    const started = new Date();
    const row = await this.cancel(order.id, { actorId: user?.id ?? null, reason: why, byStaff: false, byCustomer: true });
    await this.sendCancellation(row, why, started);
    return toOrderView(row);
  }

  // ───────────── invoice (#18) ─────────────

  /** Invoice for the owner (session) or a guest holding the order token. */
  async invoiceFor(orderNumber: string, user: AuthenticatedUser | undefined, token: string | undefined): Promise<InvoiceView> {
    const row = await findAccessibleOrder(this.prisma, orderNumber, user, token);
    return toInvoiceView(row, await this.invoiceShop(), this.app.appUrl);
  }

  /** Staff invoice / delivery label (permission checked by the controller). */
  async invoiceForStaff(orderNumber: string): Promise<InvoiceView> {
    const n = normalizeOrderNumber(orderNumber);
    if (!LOOKUP_PATTERN.test(n)) throw orderNotFound();
    const row = await this.prisma.order.findUnique({ where: { orderNumber: n }, include: orderInclude });
    if (!row) throw orderNotFound();
    return toInvoiceView(row, await this.invoiceShop(), this.app.appUrl);
  }

  private async invoiceShop(): Promise<InvoiceShop> {
    const rows = await this.prisma.businessSetting.findMany({
      where: { key: { in: [...INVOICE_SHOP_KEYS] } },
      select: { key: true, value: true },
    });
    return shopFromSettings(rows);
  }

  private async sendCancellation(row: OrderRow, reason: string, since: Date): Promise<void> {
    const refunds = row.refunds.filter((r) => r.createdAt >= since);
    const refundPaisa = refunds.reduce((s, r) => s + toPaisa(r.amount), 0);
    try {
      await this.mail.send({
        to: row.customerEmail,
        template: "order-cancelled",
        data: {
          fullName: row.customerName,
          orderNumber: row.orderNumber,
          reason,
          refund: refundPaisa > 0 ? { amount: paisaToTaka(refundPaisa), manual: refunds.some((r) => r.status === "FAILED") } : null,
          trackUrl: `${this.app.appUrl}/track-order`,
        },
      });
    } catch (err) {
      this.logger.error(
        { orderNumber: row.orderNumber, err: err instanceof Error ? err.message : String(err) },
        "order cancellation email failed",
      );
    }
  }

  /**
   * Cancels an order before SHIPPED: restocks, releases the coupon use, cancels open payments and,
   * if money was received, creates a full refund (COD: manual record; provider: PENDING, executed after commit).
   */
  async cancel(
    orderId: string,
    opts: { actorId: string | null; reason: string; byStaff: boolean; byCustomer?: boolean; onlyIfStatus?: OrderStatusValue },
  ): Promise<OrderRow> {
    const refundIds: string[] = [];
    await this.prisma.$transaction(
      async (tx) => {
        await lockOrder(tx, orderId);
        const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, payments: true } });
        if (order.status === "CANCELLED") {
          // A repeat cancel is a conflict with a clear reason, not the "already being prepared" message below.
          throw new AppError(HttpStatus.CONFLICT, "ORDER_ALREADY_CANCELLED", "অর্ডারটি ইতিমধ্যে বাতিল করা হয়েছে।", {
            details: { from: order.status, to: "CANCELLED" },
          });
        }
        if (opts.onlyIfStatus && order.status !== opts.onlyIfStatus) {
          // A background job must never cancel an order staff moved on in the meantime.
          throw new AppError(HttpStatus.CONFLICT, "INVALID_STATUS_TRANSITION", "অর্ডারের অবস্থা বদলে গেছে।", {
            details: { from: order.status, to: "CANCELLED" },
          });
        }
        if (opts.byCustomer && !isOrderCancellableByCustomer(order.status as OrderStatusValue)) {
          throw new AppError(
            HttpStatus.CONFLICT,
            "INVALID_STATUS_TRANSITION",
            "অর্ডারটি প্রস্তুত করা শুরু হয়ে গেছে, তাই এখন আর বাতিল করা যাবে না। প্রয়োজনে আমাদের সাপোর্টে যোগাযোগ করুন।",
            { details: { from: order.status, to: "CANCELLED" } },
          );
        }
        if (opts.byCustomer && order.payments.some((p) => p.status === "AUTHORIZED")) {
          // Money is held by the gateway under staff risk review: cancelling here would drop it without a refund.
          throw new AppError(
            HttpStatus.CONFLICT,
            "PAYMENT_UNDER_REVIEW",
            "আপনার পেমেন্টটি যাচাই চলছে। অর্ডার বাতিল করতে আমাদের সাপোর্টে যোগাযোগ করুন।",
          );
        }
        if (!isOrderCancellable(order.status as OrderStatusValue)) {
          throw new AppError(HttpStatus.CONFLICT, "INVALID_STATUS_TRANSITION", "পাঠানো হয়ে গেছে এমন অর্ডার বাতিল করা যায় না।", {
            details: { from: order.status, to: "CANCELLED" },
          });
        }
        await transitionOrder(tx, order, "CANCELLED", {
          actorId: opts.actorId,
          note: `বাতিল: ${opts.reason}`.slice(0, 500),
          extra: { cancelReason: opts.reason.slice(0, 500) },
        });
        await this.commerce.restockForOrder(tx, stockLines(order.items), {
          id: order.orderNumber,
          actorId: opts.actorId,
          reason: "ORDER_CANCELLED",
        });
        // Default policy (business may change it): a cancelled order gives its coupon use back.
        await this.commerce.releaseCoupon(tx, order.id);
        await this.payments.cancelOpenPayments(tx, order.id);
        for (const p of order.payments) {
          if (p.status === "PAID" || p.status === "PARTIALLY_REFUNDED") {
            const remaining = toPaisa(p.amount) - toPaisa(p.refundedAmount);
            if (remaining > 0) {
              const refund = await this.payments.createRefund(tx, {
                orderId: order.id,
                paymentId: p.id,
                amountPaisa: remaining,
                reason: `অর্ডার বাতিল: ${opts.reason}`,
                actorId: opts.actorId,
              });
              if (refund.status === "PENDING") refundIds.push(refund.id);
            }
          }
        }
        const fresh = await tx.order.findUniqueOrThrow({
          where: { id: order.id },
          select: { paymentStatus: true, payments: { select: { status: true } } },
        });
        if (
          !fresh.payments.some((p) => ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.status)) &&
          fresh.paymentStatus !== "CANCELLED"
        ) {
          await tx.order.update({ where: { id: order.id }, data: { paymentStatus: "CANCELLED" } });
        }
        await this.audit.record(
          {
            actorId: opts.actorId,
            action: opts.byStaff ? "order.cancel_by_staff" : "order.cancel",
            entityType: "Order",
            entityId: order.id,
            metadata: { orderNumber: order.orderNumber, from: order.status, reason: opts.reason },
          },
          tx,
        );
      },
      { timeout: 20_000, maxWait: 10_000 },
    );
    for (const id of refundIds) await this.payments.executeRefund(id);
    return this.prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude });
  }

  // ───────────── tracking ─────────────

  /** Public tracking: number + phone. Wrong number and wrong phone give the same 404. */
  async track(orderNumber: string, phone: string) {
    const n = normalizeOrderNumber(orderNumber);
    const notFound = new AppError(HttpStatus.NOT_FOUND, "NOT_FOUND", "এই অর্ডার নম্বর ও মোবাইল নম্বরে কোনো অর্ডার পাওয়া যায়নি।");
    if (!LOOKUP_PATTERN.test(n)) throw notFound;
    const row = await this.prisma.order.findUnique({
      where: { orderNumber: n },
      include: {
        statusHistory: { orderBy: { createdAt: "asc" } },
        items: { select: { quantity: true } },
        addresses: { where: { type: "SHIPPING" }, select: { phone: true } },
        shipments: { include: shipmentInclude, orderBy: { createdAt: "desc" } },
      },
    });
    const phones = row ? [row.customerPhone, ...row.addresses.map((a) => a.phone)] : [];
    if (!row || !phones.includes(phone)) throw notFound;
    return toTrackingView(row as unknown as OrderRow);
  }

  /**
   * Live-update subscription check (RealtimeGateway): the same proof as public tracking (order number + phone), or the
   * signed-in owner of the order. Returns the tracking view, or null when the caller may not follow this order.
   */
  async trackingForSubscriber(orderNumber: string, proof: { phone?: string; userId?: string }) {
    const row = await this.trackingRow(orderNumber);
    if (!row) return null;
    const phones = [row.customerPhone, ...row.addresses.map((a) => a.phone)];
    const ok = (proof.userId && row.userId === proof.userId) || (proof.phone && phones.includes(proof.phone));
    return ok ? toTrackingView(row as unknown as OrderRow) : null;
  }

  /** Tracking view without an access check: only for pushing to sockets that already passed trackingForSubscriber. */
  async trackingForInternal(orderNumber: string) {
    const row = await this.trackingRow(orderNumber);
    return row ? toTrackingView(row as unknown as OrderRow) : null;
  }

  private async trackingRow(orderNumber: string) {
    const n = normalizeOrderNumber(orderNumber);
    if (!LOOKUP_PATTERN.test(n)) return null;
    return this.prisma.order.findUnique({
      where: { orderNumber: n },
      include: {
        statusHistory: { orderBy: { createdAt: "asc" } },
        items: { select: { quantity: true } },
        addresses: { where: { type: "SHIPPING" }, select: { phone: true } },
        shipments: { include: shipmentInclude, orderBy: { createdAt: "desc" } },
      },
    });
  }

  // ───────────── payments glue ─────────────

  async initiatePayment(orderNumber: string, user: AuthenticatedUser | undefined, token: string | undefined) {
    const order = await findAccessibleOrder(this.prisma, orderNumber, user, token);
    return this.payments.initiate(order.id, this.cfg.pendingTtlMinutes);
  }

  async paymentStatus(orderNumber: string, user: AuthenticatedUser | undefined, token: string | undefined) {
    let order = await findAccessibleOrder(this.prisma, orderNumber, user, token);
    const latest = order.payments[0];
    if (latest && latest.status === "PENDING" && latest.provider !== "COD" && !isManualWalletProvider(latest.provider)) {
      await this.payments.refreshFromProvider(latest.id);
      order = await findAccessibleOrder(this.prisma, orderNumber, user, token);
    }
    const p = order.payments[0];
    return {
      orderNumber: order.orderNumber,
      orderStatus: order.status,
      paymentStatus: order.paymentStatus,
      provider: order.paymentProvider as PaymentProviderCode,
      amount: paisaToTaka(toPaisa(order.grandTotal)),
      attempt: p?.attempt ?? 0,
      canRetry: order.status === "PENDING_PAYMENT" && (!p || p.status === "FAILED" || p.status === "CANCELLED"),
      /** Send-money orders: "SUBMITTED" while staff have not checked the TrxID yet. */
      proofStatus: order.paymentProofs.length ? order.paymentProofs[order.paymentProofs.length - 1].status : null,
    };
  }

  /**
   * Sends a new send-money proof for an order whose earlier proof staff rejected (typo in the TrxID, wrong wallet number).
   * A full wallet payment starts a new payment attempt; a COD delivery advance gets a new proof in the wallet the customer picks.
   */
  async submitPaymentProof(dto: PaymentProofDto & { orderNumber: string }, user: AuthenticatedUser | undefined, token: string | undefined) {
    const order = await findAccessibleOrder(this.prisma, dto.orderNumber, user, token);
    const input = normaliseProofInput(dto);
    const open = order.paymentProofs.some((p) => p.status === "SUBMITTED");
    const verified = order.paymentProofs.some((p) => p.status === "VERIFIED");
    const conflict = (message: string) => new AppError(HttpStatus.CONFLICT, "CONFLICT", message);
    if (open) throw conflict("আপনার পেমেন্টের তথ্য যাচাইয়ের অপেক্ষায় আছে।");
    if (verified) throw conflict("এই অর্ডারের পেমেন্ট আগেই যাচাই হয়েছে।");

    const fullWallet = this.proofs.walletFor(order.paymentProvider);
    if (fullWallet) {
      if (order.status !== "PENDING_PAYMENT") throw conflict("এই অর্ডারের জন্য এখন পেমেন্ট করা যাবে না।");
      const receiver = await this.proofs.receiverFor(fullWallet);
      await this.prisma
        .$transaction(async (tx) => {
          await lockOrder(tx, order.id);
          const latest = await tx.payment.findFirst({ where: { orderId: order.id }, orderBy: { createdAt: "desc" } });
          let payment = latest;
          if (!latest || latest.status === "FAILED" || latest.status === "CANCELLED") {
            payment = await tx.payment.create({
              data: {
                orderId: order.id,
                provider: order.paymentProvider,
                status: "PENDING",
                amount: order.grandTotal,
                currency: order.currency,
                attempt: (latest?.attempt ?? 0) + 1,
              },
            });
            await tx.order.update({ where: { id: order.id }, data: { paymentStatus: "PENDING" } });
          }
          await tx.payment.update({
            where: { id: payment!.id },
            data: {
              providerReference: input.trxId,
              failureCode: null,
              failureMessage: null,
              providerData: {
                manual: true,
                wallet: fullWallet,
                senderNumber: input.senderNumber,
                receiverNumber: receiver,
                submittedAt: new Date().toISOString(),
              },
            },
          });
          await this.proofs.createInTx(tx, {
            orderId: order.id,
            paymentId: payment!.id,
            purpose: "FULL_PAYMENT",
            wallet: fullWallet,
            amountPaisa: toPaisa(order.grandTotal),
            receiver,
            input,
          });
        })
        .catch((err: unknown) => {
          PaymentProofsService.mapUniqueViolation(err);
          throw err;
        });
    } else if (order.paymentProvider === "COD" && order.paymentProofs.some((p) => p.purpose === "DELIVERY_ADVANCE")) {
      const choice = dto.wallet?.toUpperCase();
      if (!choice || !["BKASH", "NAGAD", "ROCKET"].includes(choice)) {
        throw new AppError(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", "ওয়ালেট বেছে নিন।", {
          fieldErrors: { "proof.wallet": "ওয়ালেট বেছে নিন।" },
        });
      }
      const wallet = choice as PaymentWalletEnum;
      const receiver = await this.proofs.receiverFor(wallet);
      const advance = order.paymentProofs.filter((p) => p.purpose === "DELIVERY_ADVANCE").at(-1)!;
      await this.prisma
        .$transaction(async (tx) => {
          await lockOrder(tx, order.id);
          await this.proofs.createInTx(tx, {
            orderId: order.id,
            paymentId: advance.paymentId,
            purpose: "DELIVERY_ADVANCE",
            wallet,
            amountPaisa: toPaisa(advance.amount),
            receiver,
            input,
          });
        })
        .catch((err: unknown) => {
          PaymentProofsService.mapUniqueViolation(err);
          throw err;
        });
    } else {
      throw conflict("এই অর্ডারে পেমেন্টের তথ্য দেওয়ার দরকার নেই।");
    }
    const fresh = await findAccessibleOrder(this.prisma, dto.orderNumber, user, token);
    return toOrderView(fresh);
  }

  /**
   * Cancels prepaid orders still PENDING_PAYMENT whose payment window expired (releases stock).
   * Exposed to staff as `POST /admin/orders/expire-unpaid` and run by JobsService every ORDER_JOBS_INTERVAL_MINUTES.
   */
  async expireUnpaid(now = new Date(), actorId: string | null = null): Promise<{ cancelled: string[] }> {
    const cutoff = new Date(now.getTime() - this.cfg.pendingTtlMinutes * 60_000);
    const proofCutoff = new Date(now.getTime() - PROOF_REVIEW_HOURS * 3_600_000);
    const stale = await this.prisma.order.findMany({
      where: {
        status: "PENDING_PAYMENT",
        payments: { none: { status: { in: ["PAID", "AUTHORIZED"] } } },
        OR: [
          // Gateway orders: the short payment window.
          { placedAt: { lt: cutoff }, paymentProofs: { none: { status: "SUBMITTED" } } },
          // Send-money orders waiting for staff: kept a day (the customer already paid), then released so fake TrxIDs cannot hold stock.
          { placedAt: { lt: proofCutoff }, paymentProofs: { some: { status: "SUBMITTED" } } },
        ],
      },
      select: { id: true, orderNumber: true },
      take: 200,
    });
    const cancelled: string[] = [];
    for (const o of stale) {
      try {
        await this.cancel(o.id, {
          actorId,
          reason: "নির্ধারিত সময়ে পেমেন্ট হয়নি",
          byStaff: actorId !== null,
          onlyIfStatus: "PENDING_PAYMENT",
        });
        cancelled.push(o.orderNumber);
      } catch (err) {
        this.logger.warn({ orderNumber: o.orderNumber, err: err instanceof Error ? err.message : String(err) }, "could not expire order");
      }
    }
    return { cancelled };
  }

  /**
   * Owner setting `codAutoCancelHours` (default OFF): cancels COD orders that are still CONFIRMED (staff never phone-confirmed
   * or moved them to PROCESSING) after that many hours, which releases their stock and coupon use. Never touches an order
   * staff already moved on (the cancel re-checks the status under the order lock). Returns the cancelled order numbers.
   */
  async autoCancelUnconfirmedCod(now = new Date()): Promise<{ cancelled: string[] }> {
    const hours = await readIntSetting(this.prisma, "codAutoCancelHours");
    if (hours === null) return { cancelled: [] };
    const cutoff = new Date(now.getTime() - hours * 3_600_000);
    const stale = await this.prisma.order.findMany({
      where: {
        status: "CONFIRMED",
        paymentProvider: "COD",
        placedAt: { lt: cutoff },
        payments: { none: { status: { in: ["PAID", "AUTHORIZED"] } } },
      },
      select: { id: true, orderNumber: true },
      orderBy: { placedAt: "asc" },
      take: 200,
    });
    const cancelled: string[] = [];
    for (const o of stale) {
      try {
        await this.cancel(o.id, {
          actorId: null,
          reason: `COD অর্ডার ${hours} ঘণ্টার মধ্যে নিশ্চিত করা হয়নি (স্বয়ংক্রিয় বাতিল)`,
          byStaff: false,
          onlyIfStatus: "CONFIRMED",
        });
        cancelled.push(o.orderNumber);
      } catch (err) {
        this.logger.warn(
          { orderNumber: o.orderNumber, err: err instanceof Error ? err.message : String(err) },
          "could not auto-cancel COD order",
        );
      }
    }
    if (cancelled.length) this.logger.log(`auto-cancelled ${cancelled.length} unconfirmed COD order(s) (older than ${hours} h)`);
    return { cancelled };
  }
}
