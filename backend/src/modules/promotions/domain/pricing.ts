/*
 * Effective unit price (pure). All amounts are integer paisa.
 * A sale rule comes from an active campaign (flash sale) and either fixes a sale price or takes a percentage off.
 */

export interface SaleRule {
  campaignId: string;
  productId: string;
  /** null = applies to the product and every variant of it. */
  variantId: string | null;
  salePricePaisa: number | null;
  discountPercent: number | null;
  startsAt: Date;
  endsAt: Date;
  isActive: boolean;
  /** Optional cap on units sold at the sale price; the rule stops applying once soldCount reaches it. */
  stockLimit?: number | null;
  soldCount?: number;
}

export interface PriceInput {
  productId: string;
  variantId: string | null;
  listPricePaisa: number;
  compareAtPricePaisa: number | null;
}

export interface EffectivePrice {
  /** What the customer pays per unit right now. */
  unitPrice: number;
  /** Price before any campaign. */
  listPrice: number;
  /** Strike-through price to display, or null. Always greater than unitPrice when set. */
  compareAtPrice: number | null;
  campaignId: string | null;
  saleEndsAt: Date | null;
}

export function isRuleActive(rule: Pick<SaleRule, "isActive" | "startsAt" | "endsAt" | "stockLimit" | "soldCount">, at: Date): boolean {
  const t = at.getTime();
  const withinCap = rule.stockLimit === null || rule.stockLimit === undefined || (rule.soldCount ?? 0) < rule.stockLimit;
  return rule.isActive && withinCap && rule.startsAt.getTime() <= t && t < rule.endsAt.getTime();
}

/** Price a rule gives for a list price; never above the list price, never negative. */
export function rulePrice(rule: Pick<SaleRule, "salePricePaisa" | "discountPercent">, listPricePaisa: number): number | null {
  let price: number | null = null;
  if (rule.salePricePaisa !== null && rule.salePricePaisa !== undefined) price = rule.salePricePaisa;
  else if (rule.discountPercent !== null && rule.discountPercent !== undefined) {
    const pct = Math.min(100, Math.max(0, rule.discountPercent));
    price = Math.round((listPricePaisa * (100 - pct)) / 100);
  }
  if (price === null) return null;
  return Math.max(0, Math.min(price, listPricePaisa));
}

export function effectiveUnitPrice(input: PriceInput, rules: readonly SaleRule[], at: Date): EffectivePrice {
  const candidates = rules.filter(
    (rule) =>
      rule.productId === input.productId && (rule.variantId === null || rule.variantId === input.variantId) && isRuleActive(rule, at),
  );
  // A rule for the exact variant beats a product-wide rule; among equals the lowest price wins.
  const specific = candidates.filter((rule) => rule.variantId !== null);
  const pool = specific.length > 0 ? specific : candidates;

  let best: { price: number; rule: SaleRule } | null = null;
  for (const rule of pool) {
    const price = rulePrice(rule, input.listPricePaisa);
    if (price === null) continue;
    if (!best || price < best.price) best = { price, rule };
  }

  const listCompare =
    input.compareAtPricePaisa !== null && input.compareAtPricePaisa > input.listPricePaisa ? input.compareAtPricePaisa : null;
  if (!best || best.price >= input.listPricePaisa) {
    return {
      unitPrice: input.listPricePaisa,
      listPrice: input.listPricePaisa,
      compareAtPrice: listCompare,
      campaignId: null,
      saleEndsAt: null,
    };
  }
  return {
    unitPrice: best.price,
    listPrice: input.listPricePaisa,
    compareAtPrice: Math.max(input.listPricePaisa, listCompare ?? 0),
    campaignId: best.rule.campaignId,
    saleEndsAt: best.rule.endsAt,
  };
}
