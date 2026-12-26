import { describe, expect, it, vi } from "vitest";
import { makeLineId } from "@/stores/cart-store";
import {
  flattenCategories,
  lineIdFor,
  mapCart,
  mapOrder,
  mapOrderStatus,
  mapPaymentStatus,
  mapProduct,
  mapProducts,
  mapQuote,
  mapReview,
  mapSiteContent,
  mapSlugList,
  mapTrackedOrder,
  mapWishlist,
  toNumber,
} from "./mappers";
import type { CartDto, OrderDto, ProductSummaryDto } from "./dto";

const product = (over: Partial<ProductSummaryDto> = {}): ProductSummaryDto => ({
  id: "p1",
  slug: "panjabi",
  name: "পাঞ্জাবি",
  price: "1200.50",
  brand: { id: "b1", name: "আড়ং" },
  category: { id: "c1", slug: "men" },
  images: [{ url: "/media/a.webp" }, "/media/b.webp", "/media/a.webp"],
  stock: 4,
  rating: 4.5,
  reviewsCount: 12,
  ...over,
});

describe("primitives", () => {
  it("parses Decimal strings and rejects junk", () => {
    expect(toNumber("12.50")).toBe(12.5);
    expect(toNumber(7)).toBe(7);
    expect(toNumber("abc", 3)).toBe(3);
    expect(toNumber(Number.NaN, 0)).toBe(0);
    expect(toNumber(null, 1)).toBe(1);
  });
});

describe("mapProduct", () => {
  it("maps a summary onto the Product type", () => {
    const p = mapProduct(product())!;
    expect(p).toMatchObject({ id: "p1", slug: "panjabi", price: 1200.5, brandId: "b1", brandName: "আড়ং", categoryId: "c1", stock: 4, rating: 4.5, reviewsCount: 12, isActive: true });
    expect(p.images).toEqual(["/media/a.webp", "/media/b.webp"]);
    expect(p.variants).toEqual([]);
  });
  it("applies a sale price and keeps the list price as compare-at", () => {
    const p = mapProduct(product({ price: 1000, salePrice: 800 }))!;
    expect(p.price).toBe(800);
    expect(p.compareAtPrice).toBe(1000);
  });
  it("skips unusable records instead of throwing", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(mapProduct(product({ price: 0 }))).toBeNull();
    expect(mapProduct(product({ price: "NaN" }))).toBeNull();
    expect(mapProduct({ id: "", slug: "", name: "", price: 1 })).toBeNull();
    expect(mapProducts([product(), product({ price: -1 })])).toHaveLength(1);
    spy.mockRestore();
  });
  it("derives stock from variants and drops invalid variants", () => {
    const p = mapProduct(product({ stock: undefined, variants: [{ id: "v1", price: 10, stock: 2, options: { size: "M" } }, { id: "v2", price: 0, stock: 5 }] }))!;
    expect(p.variants.map((v) => v.id)).toEqual(["v1"]);
    expect(p.stock).toBe(2);
  });
  it("treats unpublished status as inactive", () => {
    expect(mapProduct(product({ status: "DRAFT" }))!.isActive).toBe(false);
  });
});

describe("categories, reviews, slugs, content", () => {
  it("flattens a tree with parent ids, ordered", () => {
    const flat = flattenCategories([
      { id: "a", slug: "fashion", name: "ফ্যাশন", sortOrder: 2, children: [{ id: "a1", slug: "men", name: "ছেলেদের" }] },
      { id: "b", slug: "grocery", name: "গ্রোসারি", sortOrder: 1 },
    ]);
    expect(flat.map((c) => [c.slug, c.parentId])).toEqual([
      ["men", "a"],
      ["grocery", null],
      ["fashion", null],
    ]);
  });
  it("maps reviews with author fallback and clamps the rating", () => {
    const r = mapReview({ id: "r", rating: 9, body: "ভালো", createdAt: "2026-12-01T00:00:00Z", author: { fullName: "রহিম" }, isVerifiedPurchase: true }, "p1");
    expect(r).toMatchObject({ authorName: "রহিম", rating: 5, comment: "ভালো", productId: "p1", verifiedPurchase: true });
  });
  it("accepts every slug list shape", () => {
    expect(mapSlugList(["a", "b"])).toEqual(["a", "b"]);
    expect(mapSlugList({ items: [{ slug: "x" }, "y"] })).toEqual(["x", "y"]);
    expect(mapSlugList({ slugs: ["z"] })).toEqual(["z"]);
    expect(mapSlugList(null)).toEqual([]);
  });
  it("maps /content/site with nulls as empty strings", () => {
    const site = mapSiteContent({ contact: { phone: "01700000000", email: null, supportHours: "৯-৯", address: null }, social: { facebook: "https://fb.example", instagram: null, youtube: null } });
    expect(site).toMatchObject({ supportPhone: "01700000000", supportEmail: "", supportHours: "৯-৯", address: "", socials: { facebook: "https://fb.example", instagram: "", youtube: "" }, stats: [] });
  });
});

describe("orders", () => {
  const dto: OrderDto = {
    id: "o1",
    orderNumber: "KB-1001",
    status: "PENDING_PAYMENT",
    paymentStatus: "PENDING",
    paymentMethod: "SANDBOX",
    shippingMethod: { id: "s1", code: "STANDARD", name: "স্ট্যান্ডার্ড" },
    items: [{ productId: "p1", variantId: null, productName: "পাঞ্জাবি", unitPrice: "100", quantity: 2, image: { url: "/media/a.webp" } }],
    shippingAddress: { fullName: "ক", phone: "01700000000", division: "ঢাকা", district: "ঢাকা", upazila: "ধানমন্ডি", addressLine: "রোড ১, বাড়ি ২" },
    subtotal: "200",
    discount: 0,
    shippingFee: "60",
    total: "260",
    createdAt: "2026-12-20T10:00:00Z",
    statusHistory: [
      { status: "CONFIRMED", createdAt: "2026-12-20T11:00:00Z" },
      { status: "PENDING_PAYMENT", createdAt: "2026-12-20T10:00:00Z", note: "নতুন" },
    ],
  };
  it("maps statuses and payment states", () => {
    expect(mapOrderStatus("RETURNED")).toBe("returned");
    expect(mapOrderStatus("weird")).toBe("pending");
    expect(mapPaymentStatus("PARTIALLY_REFUNDED")).toBe("partially_refunded");
  });
  it("maps an order with totals, labels and a sorted timeline", () => {
    const o = mapOrder(dto);
    expect(o).toMatchObject({ orderNumber: "KB-1001", status: "pending", paymentStatus: "pending", paymentMethod: "sandbox", deliveryMethod: "standard", deliveryMethodLabel: "স্ট্যান্ডার্ড", subtotal: 200, deliveryCharge: 60, total: 260 });
    expect(o.items[0]).toMatchObject({ name: "পাঞ্জাবি", unitPrice: 100, quantity: 2, image: "/media/a.webp" });
    expect(o.timeline.map((t) => t.status)).toEqual(["pending", "confirmed"]);
    expect(o.timeline[1].note).toBeTruthy();
  });
  it("keeps the item count for a masked tracking view without lines", () => {
    const o = mapTrackedOrder({ orderNumber: "KB-1", status: "SHIPPED", createdAt: "2026-12-20T10:00:00Z", itemCount: 3, total: 500 });
    expect(o.items.reduce((s, i) => s + i.quantity, 0)).toBe(3);
    expect(o.status).toBe("shipped");
    expect(o.timeline).toHaveLength(1);
  });
  it("reads the placement date from placedAt, the field the tracking API sends", () => {
    const o = mapTrackedOrder({ orderNumber: "KB-2", status: "PENDING", placedAt: "2026-12-21T09:30:00Z", itemCount: 1 });
    expect(o.createdAt).toBe("2026-12-21T09:30:00Z");
    expect(o.timeline[0].at).toBe("2026-12-21T09:30:00Z");
  });
  it("maps the courier parcel; unknown statuses fall back to UNKNOWN; absent stays absent", () => {
    const o = mapTrackedOrder({
      orderNumber: "KB-3",
      status: "SHIPPED",
      placedAt: "2026-12-21T09:30:00Z",
      shipment: {
        courier: "REDX",
        courierName: "রেডএক্স (RedX)",
        trackingId: "20A316MOG0DI",
        sandbox: true,
        status: "OUT_FOR_DELIVERY",
        statusLabel: "ডেলিভারির জন্য বের হয়েছে",
        updatedAt: "2026-12-25T10:00:00Z",
        events: [
          { status: null, label: "পার্সেলটি সফল ভাবে প্লেস করা হয়েছে", at: "2026-12-25T09:00:00Z" },
          { status: "SOMETHING_NEW", label: "x", at: "2026-12-25T09:30:00Z" },
        ],
      },
    });
    expect(o.shipment).toMatchObject({ courier: "REDX", trackingId: "20A316MOG0DI", sandbox: true, status: "OUT_FOR_DELIVERY" });
    expect(o.shipment?.events.map((e) => e.status)).toEqual([null, "UNKNOWN"]);
    expect(mapTrackedOrder({ orderNumber: "KB-4", status: "CONFIRMED", shipment: null }).shipment).toBeNull();
    expect("shipment" in mapTrackedOrder({ orderNumber: "KB-5", status: "CONFIRMED" })).toBe(false);
  });
});

describe("cart, wishlist, quote", () => {
  const cart: CartDto = {
    lines: [
      { id: "l1", product: product(), quantity: 3, unitPrice: 1200.5, lineTotal: 3601.5, available: true },
      { id: "l2", product: product({ id: "p2", slug: "x" }), variant: { id: "v9", price: 50, stock: 1, options: { size: "L" } }, quantity: 3, unitPrice: 50, lineTotal: 150, available: 1, issue: "INSUFFICIENT_STOCK" },
      { id: "l3", product: product({ id: "p3", slug: "y" }), quantity: 1, unitPrice: 10, lineTotal: 10, available: false, issue: { code: "OUT_OF_STOCK" } },
    ],
    subtotal: "3651.5",
    discount: "100",
    coupon: { code: "EID10", description: "ঈদ ছাড়" },
    itemCount: 4,
  };
  it("uses the same line id scheme as the cart store", () => {
    expect(lineIdFor("p", null)).toBe(makeLineId("p", null));
    expect(lineIdFor("p", "v")).toBe(makeLineId("p", "v"));
  });
  it("maps server lines with availability issues", () => {
    const c = mapCart(cart);
    expect(c.subtotal).toBe(3651.5);
    expect(c.couponCode).toBe("EID10");
    expect(c.couponDescription).toBe("ঈদ ছাড়");
    const [ok, reduced, gone] = c.lines;
    expect(ok).toMatchObject({ serverId: "l1", lineId: "p1::base", quantity: 3, requested: 3, lineTotal: 3601.5 });
    expect(reduced).toMatchObject({ lineId: "p2::v9", quantity: 1, requested: 3, lineTotal: 50, issueCode: "INSUFFICIENT_STOCK" });
    expect(reduced.optionLabel).toContain("L");
    expect(gone).toMatchObject({ quantity: 0, stock: 0, issueCode: "OUT_OF_STOCK" });
    expect(gone.issue).toBeTruthy();
  });
  it("keeps a sale line's list price (not the compare-at price), so the cart shows the product page's percentage", () => {
    const endsAt = "2026-12-31T17:59:00.000Z";
    const c = mapCart({
      lines: [
        {
          id: "s1",
          product: product({ id: "s", slug: "gift", price: 770, compareAtPrice: 1400, listPrice: 1100, flashSale: { campaignId: "c1", endsAt } }),
          quantity: 2,
          unitPrice: 770,
          compareAtPrice: 1400,
          listPrice: 1100,
          lineTotal: 1540,
          available: true,
        },
        { id: "n1", product: product({ id: "n", slug: "plain", price: 900, compareAtPrice: 1000 }), quantity: 1, unitPrice: 900, compareAtPrice: 1000, lineTotal: 900, available: true },
      ],
      subtotal: 2440,
      discount: 0,
      itemCount: 3,
    });
    expect(c.lines[0].sale).toEqual({ listPrice: 1100, endsAt });
    expect(c.lines[1].sale).toBeUndefined();
    expect(c.lines[1].compareAtPrice).toBe(1000);
  });
  it("handles an empty cart", () => {
    expect(mapCart(null)).toMatchObject({ lines: [], subtotal: 0, couponCode: null });
  });
  it("orders the wishlist newest first", () => {
    const w = mapWishlist({ items: [{ productId: "a", addedAt: "2026-01-01" }, { productId: "b", addedAt: "2026-02-01", product: product({ id: "b" }) }] });
    expect(w.productIds).toEqual(["b", "a"]);
    expect(w.products.map((p) => p.id)).toEqual(["b"]);
  });
  it("maps a checkout quote", () => {
    expect(mapQuote({ subtotal: "100", discount: 10, shippingFee: "60", tax: null, total: "150", issues: [{ code: "PRICE_CHANGED" }] })).toMatchObject({ subtotal: 100, discount: 10, shipping: 60, tax: 0, total: 150, issues: [expect.any(String)] });
  });
});

describe("payment methods", () => {
  it("uses A05's method ids and hides disabled gateways", async () => {
    const { mapPaymentMethods } = await import("./mappers");
    const list = mapPaymentMethods([
      { method: "cod", provider: "COD", name: "ক্যাশ অন ডেলিভারি", enabled: true },
      { method: "sslcommerz", provider: "SSLCOMMERZ", name: "SSLCommerz", enabled: false, reason: "NOT_CONFIGURED" },
      { method: "sandbox", provider: "SANDBOX", name: "Sandbox", enabled: true, simulated: true },
    ]);
    expect(list.map((m) => m.value)).toEqual(["cod", "sandbox"]);
    expect(list[1].description).toContain("স্যান্ডবক্স");
  });

  it("passes through the manual wallets (send money) and the COD delivery advance", async () => {
    const { mapPaymentMethods } = await import("./mappers");
    const list = mapPaymentMethods([
      {
        method: "cod",
        provider: "COD",
        name: "ক্যাশ অন ডেলিভারি",
        enabled: true,
        advance: { mode: "delivery", wallets: [{ method: "bkash", provider: "BKASH", name: "bKash", receiver: "01711111111" }] },
      },
      { method: "bkash", provider: "BKASH", name: "bKash", enabled: true, manual: { receiver: "01711111111", accountType: "personal" } },
      { method: "rocket", provider: "ROCKET", name: "Rocket", enabled: false, reason: "NOT_CONFIGURED" },
    ]);
    expect(list.map((m) => m.value)).toEqual(["cod", "bkash"]);
    expect(list[0].advance?.wallets).toEqual([{ method: "bkash", name: "bKash", receiver: "01711111111" }]);
    expect(list[1].manual).toEqual({ receiver: "01711111111" });
    expect(list[1].description).toContain("TrxID");
  });
});
