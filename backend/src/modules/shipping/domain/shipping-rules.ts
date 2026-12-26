/**
 * Shipping fee evaluation. All commercial values (fees, thresholds, zones) come from DB rows
 * (`shipping_methods`, `shipping_rate_rules`), seeded from the existing storefront assumptions and
 * marked UNCONFIRMED (engineering/BLOCKERS.md B3). Nothing here hard-codes a price.
 */

/** Mirrors `ShippingRateRule` (amounts in paisa). */
export interface ShippingRateRule {
  id?: string;
  /** null/undefined = any division. */
  division?: string | null;
  /** null/undefined = any district. */
  district?: string | null;
  minSubtotalPaisa: number;
  /** Exclusive upper bound; null = no upper bound. */
  maxSubtotalPaisa?: number | null;
  ratePaisa: number;
  priority: number;
  isActive: boolean;
}

/** Mirrors `ShippingMethod` (amounts in paisa). */
export interface ShippingMethodRule {
  id: string;
  code: string;
  isActive: boolean;
  baseRatePaisa: number;
  /** Subtotal (before discount) at or above which the method is free; null = never. */
  freeShippingThresholdPaisa?: number | null;
  rules?: ShippingRateRule[];
}

export interface ShippingContext {
  /** Subtotal before discount (matches the storefront's free-delivery rule). */
  subtotalPaisa: number;
  division?: string | null;
  district?: string | null;
  /** A FREE_SHIPPING coupon waives the fee for any method. */
  freeShippingCoupon?: boolean;
  /**
   * Owner setting `freeDeliveryThreshold` in paisa: the single source for the free-delivery waiver, the same value
   * the storefront bar and cart use. null = no free-delivery offer. undefined = not supplied (falls back to the
   * method's own column).
   */
  freeDeliveryThresholdPaisa?: number | null;
}

/**
 * Subtotal at which a method's fee is waived by the free-delivery offer, or null when it never is.
 * The method column only marks whether the offer applies to the method (standard yes, express and pickup no,
 * as on the storefront); the amount comes from the owner setting.
 */
export function freeDeliveryThresholdFor(method: ShippingMethodRule, ctx: ShippingContext): number | null {
  if (method.freeShippingThresholdPaisa == null) return null;
  if (ctx.freeDeliveryThresholdPaisa !== undefined) return ctx.freeDeliveryThresholdPaisa;
  return method.freeShippingThresholdPaisa;
}

export type ShippingWaiver = "THRESHOLD" | "COUPON" | "EMPTY_CART" | "FREE_METHOD";

export interface ShippingQuote {
  methodId: string;
  code: string;
  feePaisa: number;
  /** Fee before any waiver (what the method/rule would cost). */
  listFeePaisa: number;
  ruleId?: string;
  waivedBy?: ShippingWaiver;
}

const norm = (s?: string | null) => (s ?? "").trim().toLowerCase();

/**
 * Matching rule with the highest priority; ties go to the most specific zone
 * (district > division > any). Rules apply to [minSubtotal, maxSubtotal).
 */
export function pickRule(rules: ShippingRateRule[] | undefined, ctx: ShippingContext): ShippingRateRule | undefined {
  if (!rules?.length) return undefined;
  const div = norm(ctx.division);
  const dist = norm(ctx.district);
  let best: { rule: ShippingRateRule; specificity: number } | undefined;
  for (const rule of rules) {
    if (!rule.isActive) continue;
    const rDiv = norm(rule.division);
    const rDist = norm(rule.district);
    if (rDiv && rDiv !== div) continue;
    if (rDist && rDist !== dist) continue;
    if (ctx.subtotalPaisa < rule.minSubtotalPaisa) continue;
    if (rule.maxSubtotalPaisa != null && ctx.subtotalPaisa >= rule.maxSubtotalPaisa) continue;
    const specificity = (rDist ? 2 : 0) + (rDiv ? 1 : 0);
    if (!best || rule.priority > best.rule.priority || (rule.priority === best.rule.priority && specificity > best.specificity)) {
      best = { rule, specificity };
    }
  }
  return best?.rule;
}

export function evaluateShipping(method: ShippingMethodRule, ctx: ShippingContext): ShippingQuote {
  const rule = pickRule(method.rules, ctx);
  const listFeePaisa = rule ? rule.ratePaisa : method.baseRatePaisa;
  if (!Number.isSafeInteger(listFeePaisa) || listFeePaisa < 0) throw new RangeError(`invalid shipping fee for ${method.code}`);
  const base = { methodId: method.id, code: method.code, listFeePaisa, ...(rule?.id ? { ruleId: rule.id } : {}) };
  if (ctx.subtotalPaisa <= 0) return { ...base, feePaisa: 0, waivedBy: "EMPTY_CART" };
  if (listFeePaisa === 0) return { ...base, feePaisa: 0, waivedBy: "FREE_METHOD" };
  if (ctx.freeShippingCoupon) return { ...base, feePaisa: 0, waivedBy: "COUPON" };
  const threshold = freeDeliveryThresholdFor(method, ctx);
  if (threshold != null && ctx.subtotalPaisa >= threshold) return { ...base, feePaisa: 0, waivedBy: "THRESHOLD" };
  return { ...base, feePaisa: listFeePaisa };
}
