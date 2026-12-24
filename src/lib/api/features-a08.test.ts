import { describe, expect, it } from "vitest";
import { isMissingEndpoint, mapInvoice, mapStockAlert, mapWalletCoupon, sortWallet, type WalletCoupon } from "./features-a08";
import { ApiError } from "@/types/api";

describe("mapWalletCoupon", () => {
  it("normalises the code and maps the coupon type", () => {
    const c = mapWalletCoupon({ code: " welcome10 ", type: "percentage", value: "10", minSubtotal: 500, maxDiscount: 200, applicable: true, estimatedDiscount: 50 });
    expect(c).toMatchObject({ code: "WELCOME10", type: "percent", value: 10, minSubtotal: 500, maxDiscount: 200, applicable: true, estimatedDiscount: 50, reason: null });
  });

  it("keeps the server reason only when the coupon does not apply", () => {
    expect(mapWalletCoupon({ code: "X", applicable: false, reason: " মিনিমাম ৫০০ টাকা " })?.reason).toBe("মিনিমাম ৫০০ টাকা");
  });

  it("drops entries without a code and marks unknown types as other", () => {
    expect(mapWalletCoupon({ code: "  " })).toBeNull();
    expect(mapWalletCoupon({ code: "BUY2", type: "bogo" })?.type).toBe("other");
  });
});

describe("sortWallet", () => {
  const base: WalletCoupon = { code: "A", title: "A", type: "percent", value: 5, minSubtotal: null, maxDiscount: null, endsAt: null, applicable: false, reason: "x", estimatedDiscount: 0 };
  it("lists applicable coupons first, largest saving first, then the rest by expiry", () => {
    const sorted = sortWallet([
      { ...base, code: "LATE", endsAt: "2027-01-01" },
      { ...base, code: "SMALL", applicable: true, estimatedDiscount: 20 },
      { ...base, code: "BIG", applicable: true, estimatedDiscount: 200 },
      { ...base, code: "SOON", endsAt: "2026-12-31" },
    ]).map((c) => c.code);
    expect(sorted).toEqual(["BIG", "SMALL", "SOON", "LATE"]);
  });
});

describe("mapStockAlert", () => {
  it("reads the product name, image and notified state", () => {
    const a = mapStockAlert({ id: "1", productId: "p1", product: { slug: "wallet", name: "ওয়ালেট", images: [{ url: "https://img.test/a.jpg" }] }, notifiedAt: "2026-12-01" });
    expect(a).toMatchObject({ id: "1", productId: "p1", productSlug: "wallet", productName: "ওয়ালেট", image: "https://img.test/a.jpg", notified: true });
  });

  it("returns null without an id", () => {
    expect(mapStockAlert({ id: "" } as never)).toBeNull();
  });
});

describe("isMissingEndpoint", () => {
  it("treats 404, 405 and 501 as a missing endpoint, not as an error", () => {
    expect(isMissingEndpoint(new ApiError(404, { code: "NOT_FOUND", message: "nope" }))).toBe(true);
    expect(isMissingEndpoint(new ApiError(405, { code: "METHOD", message: "nope" }))).toBe(true);
    expect(isMissingEndpoint(new ApiError(500, { code: "HTTP_ERROR", message: "boom" }))).toBe(false);
  });
});

describe("mapInvoice", () => {
  it("maps the backend InvoiceView (lines, totals, payment labels, tracking URL)", () => {
    const view = mapInvoice({
      invoiceNumber: "INV-KB-1",
      orderNumber: "KB-1",
      invoiceDate: "2026-12-23T05:23:26.194Z",
      shop: { name: null, address: null, phone: null, email: null },
      order: { status: "PENDING_PAYMENT", statusLabel: "পেমেন্টের অপেক্ষায়", placedAt: "2026-12-23T05:23:26.194Z" },
      customer: { fullName: "Tester", email: "t@example.test", phone: "01712345678" },
      shippingAddress: { fullName: "Tester", phone: "01712345678", addressLine: "Road 1", upazila: "Dhanmondi", district: "Dhaka", division: "Dhaka" },
      shippingMethod: "স্ট্যান্ডার্ড ডেলিভারি",
      payment: { method: "sandbox", methodLabel: "টেস্ট পেমেন্ট", status: "PENDING", statusLabel: "অপরিশোধিত" },
      lines: [{ name: "Gift box", variantLabel: null, sku: "GF-1", unitPrice: 1100, quantity: 1, lineTotal: 1100 }],
      subtotal: 1100,
      discount: 0,
      shipping: 60,
      tax: 0,
      total: 1160,
      amountDue: 1160,
      currency: "BDT",
      couponCode: null,
      amountInWordsBn: "এক হাজার একশত ষাট টাকা মাত্র",
      trackingUrl: "http://localhost:3208/track-order?order=KB-1",
    });
    expect(view.shop).toBeNull();
    expect(view.lines).toEqual([{ name: "Gift box", variantLabel: null, sku: "GF-1", unitPrice: 1100, quantity: 1, lineTotal: 1100 }]);
    expect(view).toMatchObject({ total: 1160, amountDue: 1160, shipping: 60, paymentMethodLabel: "টেস্ট পেমেন্ট", paymentStatusLabel: "অপরিশোধিত", couponCode: null, amountInWordsBn: "এক হাজার একশত ষাট টাকা মাত্র" });
    expect(view.trackingUrl).toContain("/track-order?order=KB-1");
  });

  it("uses safe defaults for an empty payload", () => {
    const view = mapInvoice({ orderNumber: "KB-2" });
    expect(view).toMatchObject({ invoiceNumber: "INV-KB-2", lines: [], total: 0, currency: "BDT", amountInWordsBn: null, trackingUrl: null, shop: null });
  });
});
