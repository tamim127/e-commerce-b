import type { CartLine } from "@/stores/cart-store";
import { MAX_QUANTITY } from "@/stores/cart-store";
import { evaluateCoupon, couponDiscount } from "@/lib/coupons";
import type { Coupon, Product, ProductVariant } from "@/types";

export const STANDARD_DELIVERY_CHARGE = 60;

export interface ResolvedLine {
  lineId: string;
  product: Product;
  variant?: ProductVariant;
  /** Quantity actually purchasable right now (capped by stock). */
  quantity: number;
  requested: number;
  stock: number;
  unitPrice: number;
  compareAtPrice?: number;
  /**
   * Running sale campaign on this line: `listPrice` is the price without it. Shown instead of `compareAtPrice`, exactly
   * like the product page, so the cart never shows a different "before" price or percentage than the product page.
   */
  sale?: { listPrice: number; endsAt: string };
  lineTotal: number;
  optionLabel: string;
}

/** The line's sale (see ResolvedLine.sale) when a campaign prices the product and the list price is above the unit price. */
export function lineSale(product: Product, listPrice: number | undefined, unitPrice: number): { sale?: ResolvedLine["sale"] } {
  if (!product.sale || listPrice === undefined || !(listPrice > unitPrice)) return {};
  return { sale: { listPrice, endsAt: product.sale.endsAt } };
}

/** Join stored cart lines with live product data. Drops lines whose product or variant no longer exists. */
export function resolveCartLines(items: CartLine[], products: Product[]): ResolvedLine[] {
  const byId = new Map(products.filter((p) => p.isActive).map((p) => [p.id, p]));
  return items.flatMap((item) => {
    const product = byId.get(item.productId);
    if (!product) return [];
    const variant = item.variantId ? product.variants.find((v) => v.id === item.variantId) : undefined;
    if (item.variantId && !variant) return [];

    const stock = variant ? variant.stock : product.stock;
    const quantity = Math.max(0, Math.min(item.quantity, stock, MAX_QUANTITY));
    const unitPrice = variant?.price ?? product.price;
    const optionLabel = variant
      ? Object.entries(variant.options)
          .map(([key, value]) => `${product.variantOptions.find((o) => o.key === key)?.label ?? key}: ${value}`)
          .join(" · ")
      : "";

    return [
      {
        lineId: item.lineId,
        product,
        variant,
        quantity,
        requested: item.quantity,
        stock,
        unitPrice,
        compareAtPrice: variant?.compareAtPrice ?? product.compareAtPrice,
        ...lineSale(product, variant ? variant.listPrice : product.sale?.listPrice, unitPrice),
        lineTotal: unitPrice * quantity,
        optionLabel,
      },
    ];
  });
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  discount: number;
  delivery: number;
  total: number;
  /** Amount still needed for free delivery; 0 once reached. */
  freeDeliveryRemaining: number;
  appliedCoupon?: Coupon;
  couponError?: string;
}

/** Totals for the cart. Out-of-stock lines (quantity 0) are excluded. */
export function computeTotals(lines: ResolvedLine[], couponCode: string | null, now: Date, freeDeliveryThreshold: number | null): CartTotals {
  const purchasable = lines.filter((line) => line.quantity > 0);
  const subtotal = purchasable.reduce((sum, line) => sum + line.lineTotal, 0);
  const itemCount = purchasable.reduce((sum, line) => sum + line.quantity, 0);
  // Owner setting (freeDeliveryThreshold): the same value the free-delivery bar and the backend waiver use. null = no offer.
  const threshold = freeDeliveryThreshold;

  let delivery = subtotal === 0 || (threshold !== null && subtotal >= threshold) ? 0 : STANDARD_DELIVERY_CHARGE;
  let discount = 0;
  let appliedCoupon: Coupon | undefined;
  let couponError: string | undefined;

  if (couponCode && subtotal > 0) {
    const result = evaluateCoupon(couponCode, subtotal, now);
    if (result.ok) {
      appliedCoupon = result.coupon;
      if (result.coupon.type === "delivery") delivery = 0;
      else discount = couponDiscount(result.coupon, subtotal);
    } else {
      couponError = result.error;
    }
  }

  return {
    itemCount,
    subtotal,
    discount,
    delivery,
    total: subtotal - discount + delivery,
    freeDeliveryRemaining: threshold !== null && subtotal > 0 && subtotal < threshold ? threshold - subtotal : 0,
    appliedCoupon,
    couponError,
  };
}
