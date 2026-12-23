/*
 * Server-side cart line resolution and totals (pure). Never trusts client prices: unit prices come from
 * the effective price (list price + active campaign). Amounts are integer paisa.
 */

/** Same per-line cap as the storefront (src/stores/cart-store.ts MAX_QUANTITY). */
export const MAX_LINE_QUANTITY = 10;

export type LineIssue = "UNAVAILABLE" | "VARIANT_REQUIRED" | "OUT_OF_STOCK" | "QUANTITY_REDUCED";

export interface LineInput {
  id: string;
  quantity: number;
  /** Product state; null when the product was deleted. */
  product: { isPublished: boolean; isVisible: boolean; deleted: boolean; hasVariants: boolean; stock: number } | null;
  /** Variant state; null when the line has no variant or the variant was deleted. */
  variant: { isActive: boolean; stock: number } | null;
  variantId: string | null;
  unitPricePaisa: number;
}

export interface ResolvedLine {
  id: string;
  requestedQuantity: number;
  /** Quantity that can be bought right now (0 when not purchasable). */
  purchasableQuantity: number;
  stock: number;
  unitPricePaisa: number;
  lineTotalPaisa: number;
  available: boolean;
  issue: LineIssue | null;
}

export function resolveLine(line: LineInput): ResolvedLine {
  const base = { id: line.id, requestedQuantity: line.quantity, unitPricePaisa: line.unitPricePaisa };
  const unavailable = (issue: LineIssue, stock = 0): ResolvedLine => ({
    ...base,
    purchasableQuantity: 0,
    stock,
    lineTotalPaisa: 0,
    available: false,
    issue,
  });

  const p = line.product;
  if (!p || p.deleted || !p.isPublished || !p.isVisible) return unavailable("UNAVAILABLE");
  if (p.hasVariants && !line.variantId) return unavailable("VARIANT_REQUIRED");
  if (line.variantId && (!line.variant || !line.variant.isActive)) return unavailable("UNAVAILABLE");

  const stock = line.variant ? line.variant.stock : p.stock;
  if (stock <= 0) return unavailable("OUT_OF_STOCK", 0);

  const purchasable = Math.max(0, Math.min(line.quantity, stock, MAX_LINE_QUANTITY));
  return {
    ...base,
    purchasableQuantity: purchasable,
    stock,
    lineTotalPaisa: purchasable * line.unitPricePaisa,
    available: true,
    issue: purchasable < line.quantity ? "QUANTITY_REDUCED" : null,
  };
}

export interface CartTotals {
  itemCount: number;
  subtotalPaisa: number;
  discountPaisa: number;
  /** subtotal - discount (shipping is quoted by checkout). */
  totalPaisa: number;
}

export function computeCartTotals(lines: readonly ResolvedLine[], discountPaisa: number): CartTotals {
  const purchasable = lines.filter((line) => line.available && line.purchasableQuantity > 0);
  const subtotalPaisa = purchasable.reduce((sum, line) => sum + line.lineTotalPaisa, 0);
  const itemCount = purchasable.reduce((sum, line) => sum + line.purchasableQuantity, 0);
  const discount = Math.max(0, Math.min(discountPaisa, subtotalPaisa));
  return { itemCount, subtotalPaisa, discountPaisa: discount, totalPaisa: subtotalPaisa - discount };
}

/** Merge guest lines into user lines: same product+variant adds up (capped), others are appended. */
export function mergeLineQuantities<T extends { productId: string; variantId: string | null; quantity: number }>(
  userLines: readonly T[],
  guestLines: readonly T[],
): { productId: string; variantId: string | null; quantity: number }[] {
  const key = (l: { productId: string; variantId: string | null }) => `${l.productId}:${l.variantId ?? ""}`;
  const merged = new Map<string, { productId: string; variantId: string | null; quantity: number }>();
  for (const line of [...userLines, ...guestLines]) {
    const existing = merged.get(key(line));
    if (existing) existing.quantity = Math.min(MAX_LINE_QUANTITY, existing.quantity + line.quantity);
    else
      merged.set(key(line), { productId: line.productId, variantId: line.variantId, quantity: Math.min(MAX_LINE_QUANTITY, line.quantity) });
  }
  return [...merged.values()];
}
