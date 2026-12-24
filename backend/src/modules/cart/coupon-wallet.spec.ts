import type { ResolvedCart } from "./cart.service";
import { cartCouponLines } from "./coupon-wallet.service";

function line(overrides: Partial<ResolvedCart["lines"][number]>): ResolvedCart["lines"][number] {
  return {
    id: "l1",
    productId: "p1",
    variantId: null,
    quantity: 2,
    requestedQuantity: 2,
    unitPricePaisa: 25000,
    listPricePaisa: 25000,
    compareAtPricePaisa: null,
    lineTotalPaisa: 50000,
    available: true,
    issue: null,
    campaignId: null,
    productName: "x",
    productSlug: "x",
    sku: null,
    variantLabel: null,
    options: null,
    imageUrl: null,
    ...overrides,
  };
}

describe("coupon wallet lines (Features v2 #15)", () => {
  it("prices only purchasable lines, with the server unit price", () => {
    const cart = {
      lines: [
        line({ id: "a", productId: "p1", quantity: 2, unitPricePaisa: 25000 }),
        line({ id: "b", productId: "p2", available: false, quantity: 0, unitPricePaisa: 9000 }),
        line({ id: "c", productId: "p3", variantId: "v3", quantity: 0, available: true, unitPricePaisa: 100 }),
      ],
    } as unknown as ResolvedCart;
    expect(cartCouponLines(cart)).toEqual([{ productId: "p1", variantId: null, quantity: 2, unitPricePaisa: 25000 }]);
  });
});
