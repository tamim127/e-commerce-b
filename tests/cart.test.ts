import { describe, expect, it } from "vitest";
import { computeTotals, resolveCartLines, STANDARD_DELIVERY_CHARGE } from "@/lib/cart";
import { PRODUCTS } from "@/data/products";
import type { CartLine } from "@/stores/cart-store";

const NOW = new Date("2026-12-14T12:00:00+06:00");
const THRESHOLD = 1500; // owner setting (storefront default)
const honey = PRODUCTS.find((p) => p.id === "gr-honey")!; // 480, stock 180, no variants
const panjabi = PRODUCTS.find((p) => p.id === "ban-cotton-panjabi")!; // variants, price 1290

const line = (productId: string, quantity: number, variantId: string | null = null): CartLine => ({
  lineId: `${productId}::${variantId ?? "base"}`,
  productId,
  variantId,
  quantity,
});

describe("resolveCartLines", () => {
  it("drops lines whose product no longer exists", () => {
    const lines = resolveCartLines([line("missing-product", 1)], PRODUCTS);
    expect(lines).toHaveLength(0);
  });

  it("drops lines whose variant no longer exists", () => {
    const lines = resolveCartLines([line(panjabi.id, 1, "does-not-exist")], PRODUCTS);
    expect(lines).toHaveLength(0);
  });

  it("caps quantity at the available stock and flags the shortfall", () => {
    const variant = panjabi.variants[0];
    const lines = resolveCartLines([line(panjabi.id, 99, variant.id)], PRODUCTS);
    expect(lines[0].quantity).toBe(variant.stock);
    expect(lines[0].requested).toBe(99);
  });

  it("uses the variant price when a variant is selected", () => {
    const variant = panjabi.variants[0];
    const [resolved] = resolveCartLines([line(panjabi.id, 1, variant.id)], PRODUCTS);
    expect(resolved.unitPrice).toBe(variant.price);
  });

  it("carries a running sale (list price + end) so the cart shows the product page's sale price", () => {
    const endsAt = "2026-12-31T17:59:00.000Z";
    const onSale = { ...honey, price: 336, compareAtPrice: 600, sale: { campaignId: "c1", endsAt, listPrice: 480 } };
    const [resolved] = resolveCartLines([line(honey.id, 1)], [onSale]);
    expect(resolved.sale).toEqual({ listPrice: 480, endsAt });
    const [plain] = resolveCartLines([line(honey.id, 1)], PRODUCTS);
    expect(plain.sale).toBeUndefined();
  });
});

describe("computeTotals", () => {
  it("charges standard delivery below the free-shipping threshold", () => {
    const lines = resolveCartLines([line(honey.id, 1)], PRODUCTS); // 480
    const totals = computeTotals(lines, null, NOW, THRESHOLD);
    expect(totals.subtotal).toBe(480);
    expect(totals.delivery).toBe(STANDARD_DELIVERY_CHARGE);
    expect(totals.total).toBe(480 + STANDARD_DELIVERY_CHARGE);
  });

  it("makes delivery free at the threshold", () => {
    const lines = resolveCartLines([line(honey.id, 4)], PRODUCTS); // 1920
    const totals = computeTotals(lines, null, NOW, THRESHOLD);
    expect(totals.delivery).toBe(0);
    expect(totals.freeDeliveryRemaining).toBe(0);
  });

  it("reports how much is still needed for free delivery", () => {
    const lines = resolveCartLines([line(honey.id, 2)], PRODUCTS); // 960
    expect(computeTotals(lines, null, NOW, THRESHOLD).freeDeliveryRemaining).toBe(540);
  });

  it("applies a percentage coupon and keeps the total consistent", () => {
    const lines = resolveCartLines([line(honey.id, 4)], PRODUCTS); // 1920
    const totals = computeTotals(lines, "BAJAR10", NOW, THRESHOLD);
    expect(totals.discount).toBe(192);
    expect(totals.total).toBe(1920 - 192);
  });

  it("waives delivery for a delivery coupon", () => {
    const lines = resolveCartLines([line(honey.id, 1)], PRODUCTS);
    const totals = computeTotals(lines, "FREESHIP", NOW, THRESHOLD);
    expect(totals.delivery).toBe(0);
    expect(totals.appliedCoupon?.code).toBe("FREESHIP");
  });

  it("reports a coupon error and ignores the coupon when the minimum is not met", () => {
    const lines = resolveCartLines([line(honey.id, 1)], PRODUCTS); // 480 < 500
    const totals = computeTotals(lines, "BAJAR10", NOW, THRESHOLD);
    expect(totals.discount).toBe(0);
    expect(totals.couponError).toBeDefined();
  });

  it("excludes out-of-stock lines from totals", () => {
    const soldOut = { ...honey, stock: 0 };
    const lines = resolveCartLines([line(honey.id, 2)], [soldOut]);
    expect(computeTotals(lines, null, NOW, THRESHOLD).subtotal).toBe(0);
  });
});
