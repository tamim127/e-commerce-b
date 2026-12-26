import type { Request } from "express";
import type { Prisma } from "../../generated/prisma/client";

/**
 * Narrow views of services owned by A04 (engineering/AGENT_OWNERSHIP.md "Additions").
 * `commerce.adapter.ts` binds these tokens to the real classes; services here depend only on the
 * interfaces, so they can be unit tested with fakes.
 */

export type Tx = Prisma.TransactionClient;

export interface CheckoutCartLine {
  productId: string;
  variantId: string | null;
  quantity: number;
}

export interface CheckoutCart {
  cartId: string;
  /** Coupon code applied to the cart (if any). */
  couponCode: string | null;
  lines: CheckoutCartLine[];
  /** Lines the cart service flagged (unavailable, variant required, out of stock, quantity reduced). Orders are refused while any exist. */
  issues: Array<{ productId: string; variantId: string | null; issue: string; requestedQuantity: number; availableQuantity: number }>;
}

export interface StockLine {
  productId: string;
  variantId: string | null;
  quantity: number;
  /** Flash-sale campaign the unit was sold under (counts against its stock limit). */
  campaignId?: string | null;
}

export interface CouponQuote {
  ok: boolean;
  couponId?: string;
  code?: string;
  discountPaisa: number;
  freeShipping: boolean;
  /** Bengali message when !ok. */
  message?: string;
  reason?: string;
}

export interface UnitPrice {
  unitPricePaisa: number;
  compareAtPricePaisa: number | null;
  campaignId: string | null;
}

/** A04 cart (CartService.getForRequest / clear). */
export interface CartPort {
  getCart(req: Request): Promise<CheckoutCart | null>;
  clearCart(cartId: string, tx: Tx): Promise<void>;
}

/** A04 pricing, coupons, inventory. */
export interface CommercePort {
  /** Effective unit price (list price + active flash sale) per line, keyed by `lineKey`. Missing key = not sellable. */
  unitPrices(refs: Array<{ productId: string; variantId: string | null }>, at: Date, tx: Tx): Promise<Map<string, UnitPrice>>;
  /** Evaluates a coupon code against priced lines (no side effects). */
  evaluateCoupon(input: {
    code: string;
    lines: Array<StockLine & { unitPricePaisa: number }>;
    userId: string | null;
    tx: Tx;
    at: Date;
  }): Promise<CouponQuote>;
  /** Inside the order transaction: atomic global/per-user limit re-check + redemption row. Throws 422 COUPON_INVALID. */
  redeemCoupon(tx: Tx, input: { couponId: string; orderId: string; userId: string | null; amountPaisa: number }): Promise<void>;
  /** Gives coupon usage back for a cancelled order. */
  releaseCoupon(tx: Tx, orderId: string): Promise<void>;
  /** Conditional decrement; throws AppError 409 OUT_OF_STOCK with details.lines. */
  decrementForOrder(tx: Tx, lines: StockLine[], ref: { id: string; actorId?: string | null }): Promise<void>;
  restockForOrder(
    tx: Tx,
    lines: StockLine[],
    ref: { id: string; actorId?: string | null; reason: "ORDER_CANCELLED" | "RETURN" },
  ): Promise<void>;
}

export const CART_PORT = Symbol("CART_PORT");
export const COMMERCE_PORT = Symbol("COMMERCE_PORT");

export const lineKey = (productId: string, variantId: string | null) => `${productId}:${variantId ?? ""}`;
