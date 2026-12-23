/*
 * Back-in-stock alerts (Features v2 #16), pure rules.
 */

/** A stock unit went from empty to available: the moment subscribers are told. */
export function isRestock(before: number, after: number): boolean {
  return before <= 0 && after > 0;
}

export function normalizeAlertEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export interface AlertTargetProduct {
  stock: number;
  variants: ReadonlyArray<{ id: string; isActive: boolean; stock: number }>;
}

export type AlertTargetCheck =
  | { ok: true }
  | { ok: false; code: "VARIANT_NOT_FOUND" | "IN_STOCK"; message: string; field?: "variantId" };

/**
 * An alert may only be created for something the shopper cannot buy right now:
 * - a variant: that active variant has no stock;
 * - a product without variants: the product has no stock;
 * - a product with variants and no variantId ("any variant"): every active variant is out of stock.
 */
export function checkAlertTarget(product: AlertTargetProduct, variantId: string | null): AlertTargetCheck {
  const active = product.variants.filter((v) => v.isActive);
  if (variantId) {
    const v = active.find((x) => x.id === variantId);
    if (!v) return { ok: false, code: "VARIANT_NOT_FOUND", message: "ভ্যারিয়েন্টটি পাওয়া যায়নি", field: "variantId" };
    return v.stock > 0 ? { ok: false, code: "IN_STOCK", message: "এই পণ্যটি এখন স্টকে আছে" } : { ok: true };
  }
  const inStock = active.length > 0 ? active.some((v) => v.stock > 0) : product.stock > 0;
  return inStock ? { ok: false, code: "IN_STOCK", message: "এই পণ্যটি এখন স্টকে আছে" } : { ok: true };
}

/**
 * Which pending alerts a restock of (productId, variantId) answers: alerts for that exact variant, plus
 * product-level alerts ("any variant", or a product without variants).
 */
export function alertMatchesRestock(alert: { variantId: string | null }, restockedVariantId: string | null): boolean {
  return alert.variantId === null || alert.variantId === restockedVariantId;
}

/** Most pending alerts one email may hold (abuse guard for guest subscriptions). */
export const MAX_PENDING_ALERTS_PER_EMAIL = 30;
