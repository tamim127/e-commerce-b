import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppError } from "../../common/contracts";
import { PrismaService } from "../../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { ShippingService } from "../shipping/shipping.service";
import type { ShippingQuote } from "../shipping/domain/shipping-rules";
import { TaxService, type TaxPolicy } from "../tax/tax.service";
import { computeTotals, paisaToTaka, toPaisa, type Totals } from "./domain/totals";
import {
  CART_PORT,
  COMMERCE_PORT,
  lineKey,
  type CartPort,
  type CheckoutCartLine,
  type CommercePort,
  type CouponQuote,
  type Tx,
} from "./ports";

export type LineIssue = "UNAVAILABLE" | "VARIANT_REQUIRED" | "OUT_OF_STOCK";

export interface PricedLine {
  productId: string;
  variantId: string | null;
  quantity: number;
  unitPricePaisa: number;
  compareAtPricePaisa: number | null;
  /** Flash-sale campaign behind the unit price (for its stock limit), or null. */
  campaignId: string | null;
  lineTotalPaisa: number;
  /** Units in stock right now (informational; the order transaction re-checks atomically). */
  available: number;
  issue?: LineIssue;
  snapshot: {
    productName: string;
    productSlug: string;
    sku: string | null;
    variantLabel: string | null;
    options: unknown;
    imageUrl: string | null;
  };
}

export interface PricedCheckout {
  lines: PricedLine[];
  coupon: CouponQuote | null;
  shipping: ShippingQuote & { name: string; requiresAddress: boolean };
  tax: TaxPolicy;
  totals: Totals;
}

export interface PriceCheckoutInput {
  lines: CheckoutCartLine[];
  couponCode: string | null;
  shippingMethod: string;
  division?: string | null;
  district?: string | null;
  userId: string | null;
  at: Date;
}

/** API JSON for `POST /checkout/quote` (Taka numbers). */
export interface CheckoutQuoteView {
  lines: Array<{
    productId: string;
    variantId: string | null;
    name: string;
    slug: string;
    variantLabel: string | null;
    image: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    available: number;
    issue?: LineIssue;
  }>;
  coupon: { code: string; applied: boolean; discount: number; freeShipping: boolean; message?: string } | null;
  shippingMethod: { id: string; code: string; name: string; fee: number; listFee: number; waivedBy?: string };
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  currency: "BDT";
  taxInfo: { rate: number; inclusive: boolean; confirmed: boolean };
  /** True when any line has an issue: an order cannot be placed until the cart is fixed. */
  blocked: boolean;
}

const pct = (bps: number) => bps / 100;

export function toQuoteView(p: PricedCheckout): CheckoutQuoteView {
  return {
    lines: p.lines.map((l) => ({
      productId: l.productId,
      variantId: l.variantId,
      name: l.snapshot.productName,
      slug: l.snapshot.productSlug,
      variantLabel: l.snapshot.variantLabel,
      image: l.snapshot.imageUrl,
      quantity: l.quantity,
      unitPrice: paisaToTaka(l.unitPricePaisa),
      lineTotal: paisaToTaka(l.lineTotalPaisa),
      available: l.available,
      ...(l.issue ? { issue: l.issue } : {}),
    })),
    coupon: p.coupon
      ? {
          code: p.coupon.code ?? "",
          applied: p.coupon.ok,
          discount: paisaToTaka(p.coupon.ok ? p.totals.discountPaisa : 0),
          freeShipping: p.coupon.ok && p.coupon.freeShipping,
          ...(p.coupon.ok ? {} : { message: p.coupon.message }),
        }
      : null,
    shippingMethod: {
      id: p.shipping.methodId,
      code: p.shipping.code,
      name: p.shipping.name,
      fee: paisaToTaka(p.shipping.feePaisa),
      listFee: paisaToTaka(p.shipping.listFeePaisa),
      ...(p.shipping.waivedBy ? { waivedBy: p.shipping.waivedBy } : {}),
    },
    subtotal: paisaToTaka(p.totals.subtotalPaisa),
    discount: paisaToTaka(p.totals.discountPaisa),
    shipping: paisaToTaka(p.totals.shippingPaisa),
    tax: paisaToTaka(p.totals.taxPaisa),
    total: paisaToTaka(p.totals.totalPaisa),
    currency: "BDT",
    taxInfo: { rate: pct(p.tax.rateBps), inclusive: p.tax.inclusive, confirmed: p.tax.confirmed },
    blocked: p.lines.length === 0 || p.lines.some((l) => l.issue),
  };
}

export const EMPTY_CART_ERROR = () => new AppError(HttpStatus.UNPROCESSABLE_ENTITY, "CART_EMPTY", "আপনার কার্ট খালি।");

/**
 * Server-side pricing. Prices, stock, coupon, shipping and tax all come from the DB/configuration;
 * nothing the client sends about money is used.
 */
@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly shipping: ShippingService,
    private readonly settings: SettingsService,
    private readonly tax: TaxService,
    @Inject(COMMERCE_PORT) private readonly commerce: CommercePort,
    @Inject(CART_PORT) private readonly cart: CartPort,
  ) {}

  getCart(req: Request) {
    return this.cart.getCart(req);
  }

  async quote(
    req: Request,
    input: { shippingMethod: string; division?: string | null; district?: string | null; couponCode?: string | null },
    userId: string | null,
  ): Promise<CheckoutQuoteView> {
    const cart = await this.cart.getCart(req);
    if (!cart || cart.lines.length === 0) throw EMPTY_CART_ERROR();
    const priced = await this.prisma.$transaction((tx) =>
      this.price(
        {
          lines: cart.lines,
          couponCode: input.couponCode ?? cart.couponCode,
          shippingMethod: input.shippingMethod,
          division: input.division,
          district: input.district,
          userId,
          at: new Date(),
        },
        tx,
      ),
    );
    return toQuoteView(priced);
  }

  /** Prices lines from the DB inside `tx`. Lines with problems carry `issue` (callers decide whether to fail). */
  async price(input: PriceCheckoutInput, tx: Tx): Promise<PricedCheckout> {
    const merged = mergeLines(input.lines);
    const productIds = [...new Set(merged.map((l) => l.productId))];
    const products = await tx.product.findMany({
      where: { id: { in: productIds } },
      include: { variants: true, images: { orderBy: { position: "asc" }, take: 1 } },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    const prices = await this.commerce.unitPrices(
      merged.map((l) => ({ productId: l.productId, variantId: l.variantId })),
      input.at,
      tx,
    );

    const lines: PricedLine[] = merged.map((l) => {
      const product = byId.get(l.productId);
      const variant = l.variantId ? product?.variants.find((v) => v.id === l.variantId) : undefined;
      const price = prices.get(lineKey(l.productId, l.variantId));
      const unitPricePaisa = price?.unitPricePaisa ?? 0;
      let issue: LineIssue | undefined;
      let available = 0;
      if (!product || product.status !== "ACTIVE" || product.deletedAt) issue = "UNAVAILABLE";
      else if (l.variantId && (!variant || !variant.isActive)) issue = "UNAVAILABLE";
      else if (!l.variantId && product.variants.some((v) => v.isActive)) issue = "VARIANT_REQUIRED";
      else {
        available = variant ? variant.stock : product.stock;
        if (available < l.quantity) issue = "OUT_OF_STOCK";
        if (!price) issue = "UNAVAILABLE";
      }
      return {
        productId: l.productId,
        variantId: l.variantId,
        quantity: l.quantity,
        unitPricePaisa,
        compareAtPricePaisa: price?.compareAtPricePaisa ?? null,
        campaignId: price?.campaignId ?? null,
        lineTotalPaisa: unitPricePaisa * l.quantity,
        available,
        ...(issue ? { issue } : {}),
        snapshot: {
          productName: product?.name ?? "",
          productSlug: product?.slug ?? "",
          sku: variant?.sku ?? product?.sku ?? null,
          variantLabel: variant?.label ?? null,
          options: variant?.options ?? null,
          imageUrl: variant?.imageUrl ?? product?.images[0]?.url ?? null,
        },
      };
    });

    const sellable = lines.filter((l) => !l.issue || l.issue === "OUT_OF_STOCK");
    const subtotalPaisa = sellable.reduce((s, l) => s + l.lineTotalPaisa, 0);

    let coupon: CouponQuote | null = null;
    const code = input.couponCode?.trim();
    if (code) {
      coupon = await this.commerce.evaluateCoupon({
        code,
        lines: sellable.map((l) => ({
          productId: l.productId,
          variantId: l.variantId,
          quantity: l.quantity,
          unitPricePaisa: l.unitPricePaisa,
        })),
        userId: input.userId,
        tx,
        at: input.at,
      });
      if (!coupon.code) coupon = { ...coupon, code: code.toUpperCase() };
    }

    const method = await this.shipping.findActive(input.shippingMethod, tx);
    // Owner setting (defaults to the storefront's 1500 when unset); null = no free-delivery offer.
    const offer = (await this.settings.getPublic()).freeDeliveryThreshold;
    const shippingQuote = this.shipping.quote(method, {
      subtotalPaisa,
      division: input.division,
      district: input.district,
      freeShippingCoupon: Boolean(coupon?.ok && coupon.freeShipping),
      freeDeliveryThresholdPaisa: offer === null ? null : toPaisa(offer),
    });
    const tax = await this.tax.getPolicy();
    const totals = computeTotals({
      lines: sellable.map((l) => ({ unitPricePaisa: l.unitPricePaisa, quantity: l.quantity })),
      discountPaisa: coupon?.ok ? coupon.discountPaisa : 0,
      shippingPaisa: shippingQuote.feePaisa,
      taxRateBps: tax.rateBps,
      taxInclusive: tax.inclusive,
    });
    return { lines, coupon, shipping: { ...shippingQuote, name: method.name, requiresAddress: method.requiresAddress }, tax, totals };
  }
}

/** Same product+variant on several lines is summed (defensive; the cart already dedupes). */
export function mergeLines(lines: CheckoutCartLine[]): CheckoutCartLine[] {
  const out = new Map<string, CheckoutCartLine>();
  for (const l of lines) {
    if (!Number.isInteger(l.quantity) || l.quantity <= 0) continue;
    const k = lineKey(l.productId, l.variantId);
    const prev = out.get(k);
    out.set(k, prev ? { ...prev, quantity: prev.quantity + l.quantity } : { ...l });
  }
  return [...out.values()];
}
