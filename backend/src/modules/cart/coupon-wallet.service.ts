import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import type { AuthenticatedUser } from "../../common/contracts";
import { paisaToTaka } from "../catalog/domain/money";
import type { CouponEvaluation } from "../promotions/domain/coupon-rules";
import { CouponService, toCouponRecord, type CouponLine } from "../promotions/coupon.service";
import { CartService, type ResolvedCart } from "./cart.service";

/**
 * Rejections that can never change for this shopper, so the coupon wallet does not list them (Features v2 #15):
 * the per-user limit is used up, or the coupon is for a first order that already happened.
 */
const HIDDEN_FROM_WALLET = new Set<string>(["USER_LIMIT_REACHED", "FIRST_ORDER_ONLY"]);

/** Lines the coupon rules price: purchasable lines of the current cart, with the server-computed unit price. */
export function cartCouponLines(cart: ResolvedCart): CouponLine[] {
  return cart.lines
    .filter((l) => l.available && l.quantity > 0)
    .map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity, unitPricePaisa: l.unitPricePaisa }));
}

/** Coupon wallet and best coupon (Features v2 #15). Every amount is computed here with the checkout coupon rules. */
@Injectable()
export class CouponWalletService {
  constructor(
    private readonly cart: CartService,
    private readonly coupons: CouponService,
  ) {}

  /** GET /me/coupons: public coupons against the signed-in customer's cart. */
  async wallet(req: Request, user: AuthenticatedUser) {
    const cart = await this.cart.getForRequest(req);
    const results = await this.coupons.evaluateMany(cartCouponLines(cart), await this.coupons.publicCandidates(), user.id);
    const items = results
      .filter(({ evaluation }) => evaluation.ok || !HIDDEN_FROM_WALLET.has(evaluation.reason))
      .map(({ coupon, evaluation }) => {
        const record = toCouponRecord(coupon);
        const reason = evaluation.ok ? undefined : evaluation.reason;
        return {
          code: record.code,
          title: record.description || record.code,
          type: record.type,
          value: record.type === "PERCENT" ? record.value : paisaToTaka(record.value),
          minSubtotal: paisaToTaka(record.minSubtotalPaisa),
          maxDiscount: record.maxDiscountPaisa === null ? null : paisaToTaka(record.maxDiscountPaisa),
          endsAt: coupon.expiresAt,
          applicable: evaluation.ok,
          ...(reason ? { reason } : {}),
          estimatedDiscount: evaluation.ok ? paisaToTaka(evaluation.discountPaisa) : 0,
        };
      })
      .sort(
        (a, b) => Number(b.applicable) - Number(a.applicable) || b.estimatedDiscount - a.estimatedDiscount || a.code.localeCompare(b.code),
      );
    return { items };
  }

  /**
   * GET /cart/coupons/best: the applicable public coupon with the largest discount for the current cart (guest or signed-in).
   * Free-shipping coupons count only when they take money off the subtotal. `{ code: null, estimatedDiscount: 0 }` when none.
   */
  async best(req: Request): Promise<{ code: string | null; estimatedDiscount: number }> {
    const cart = await this.cart.getForRequest(req);
    const user = (req as Request & { user?: AuthenticatedUser }).user;
    const results = await this.coupons.evaluateMany(cartCouponLines(cart), await this.coupons.publicCandidates(), user?.id ?? null);
    let best: { code: string; discountPaisa: number } | null = null;
    for (const { coupon, evaluation } of results) {
      const ev: CouponEvaluation = evaluation;
      if (!ev.ok || ev.discountPaisa <= 0) continue;
      const code = coupon.code;
      if (!best || ev.discountPaisa > best.discountPaisa || (ev.discountPaisa === best.discountPaisa && code < best.code)) {
        best = { code, discountPaisa: ev.discountPaisa };
      }
    }
    return best ? { code: best.code, estimatedDiscount: paisaToTaka(best.discountPaisa) } : { code: null, estimatedDiscount: 0 };
  }
}
