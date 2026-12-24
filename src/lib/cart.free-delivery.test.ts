import { describe, expect, it } from "vitest";
import { computeTotals, STANDARD_DELIVERY_CHARGE, type ResolvedLine } from "@/lib/cart";
import { checkoutTotals, standardDeliveryDescription } from "@/lib/checkout";
import { freeDeliveryProgress } from "@/lib/conversion/free-delivery";
import { DEFAULT_FREE_DELIVERY_THRESHOLD } from "@/lib/api/features-a12";

// One owner setting value, used by the bar, the cart fee and the checkout fee. The backend test
// (backend/src/modules/shipping/domain/shipping-rules.spec.ts) uses the same 2000 taka (200000 paisa).
const OWNER_THRESHOLD = 2000;
const now = new Date("2026-12-24T10:00:00Z");

function line(lineTotal: number, quantity = 1): ResolvedLine {
  return { lineId: `l-${lineTotal}`, product: {} as ResolvedLine["product"], quantity, requested: quantity, stock: 99, unitPrice: lineTotal, lineTotal, optionLabel: "" };
}

describe("free delivery: one owner threshold for the bar, the cart and the checkout", () => {
  it("the owner setting moves all three together", () => {
    for (const [subtotal, expectedFee] of [
      [1999, STANDARD_DELIVERY_CHARGE],
      [OWNER_THRESHOLD, 0],
    ] as const) {
      const bar = freeDeliveryProgress(subtotal, OWNER_THRESHOLD);
      const cart = computeTotals([line(subtotal)], null, now, OWNER_THRESHOLD);
      const checkout = checkoutTotals([line(subtotal)], null, "standard", now, OWNER_THRESHOLD);

      expect(cart.delivery).toBe(expectedFee);
      expect(checkout.shipping).toBe(expectedFee);
      expect(bar.state).toBe(subtotal >= OWNER_THRESHOLD ? "unlocked" : "progress");
      expect(bar.threshold).toBe(OWNER_THRESHOLD);
    }
  });

  it("the remaining amount shown on the bar equals the cart's remaining amount", () => {
    const subtotal = 1800;
    expect(freeDeliveryProgress(subtotal, OWNER_THRESHOLD).remaining).toBe(200);
    expect(computeTotals([line(subtotal)], null, now, OWNER_THRESHOLD).freeDeliveryRemaining).toBe(200);
  });

  it("a changed value is used: the old 1500 no longer waives delivery", () => {
    expect(computeTotals([line(1600)], null, now, OWNER_THRESHOLD).delivery).toBe(STANDARD_DELIVERY_CHARGE);
    expect(computeTotals([line(1600)], null, now, DEFAULT_FREE_DELIVERY_THRESHOLD).delivery).toBe(0);
  });

  it("null (owner turned the offer off) means no bar, no waiver, no remaining amount", () => {
    expect(freeDeliveryProgress(5000, null).state).toBe("off");
    const cart = computeTotals([line(5000)], null, now, null);
    expect(cart.delivery).toBe(STANDARD_DELIVERY_CHARGE);
    expect(cart.freeDeliveryRemaining).toBe(0);
    expect(checkoutTotals([line(5000)], null, "standard", now, null).shipping).toBe(STANDARD_DELIVERY_CHARGE);
    expect(standardDeliveryDescription(null)).not.toContain("ফ্রি");
  });

  it("express and pickup are unaffected by the threshold", () => {
    expect(checkoutTotals([line(5000)], null, "express", now, OWNER_THRESHOLD).shipping).toBe(150);
    expect(checkoutTotals([line(5000)], null, "pickup", now, OWNER_THRESHOLD).shipping).toBe(0);
  });

  it("the standard delivery copy names the owner amount", () => {
    expect(standardDeliveryDescription(OWNER_THRESHOLD)).toContain("২০০০");
  });

  it("the storefront default is the site config value (1500)", () => {
    expect(DEFAULT_FREE_DELIVERY_THRESHOLD).toBe(1500);
  });
});
