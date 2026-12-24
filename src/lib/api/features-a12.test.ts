import { describe, expect, it } from "vitest";
import { applyStandardMethodWaiver, defaultFeatureSettings, mapFeatureSettings, normalizePhone, normalizeWhatsApp, safeHttpsUrl } from "./features-a12";

describe("free-delivery bar follows the standard method's waiver (backend freeDeliveryThresholdFor)", () => {
  const owner = mapFeatureSettings({ freeDeliveryThreshold: 1500 });

  it("keeps the owner threshold when the standard method has its own threshold", () => {
    const methods = [{ code: "standard", freeShippingThreshold: 1500 }, { code: "express", freeShippingThreshold: null }];
    expect(applyStandardMethodWaiver(owner, methods).freeDeliveryThreshold).toBe(1500);
  });

  it("shows no bar (threshold null) when the standard method's threshold is null, even with an owner amount", () => {
    const methods = [{ code: "standard", freeShippingThreshold: null }];
    expect(applyStandardMethodWaiver(owner, methods).freeDeliveryThreshold).toBeNull();
  });

  it("leaves the owner value when the methods are unknown (read failed or no standard method)", () => {
    expect(applyStandardMethodWaiver(owner, null).freeDeliveryThreshold).toBe(1500);
    expect(applyStandardMethodWaiver(owner, [{ code: "express", freeShippingThreshold: null }]).freeDeliveryThreshold).toBe(1500);
  });

  it("does not turn on an offer the owner switched off", () => {
    const off = mapFeatureSettings({ freeDeliveryThreshold: null });
    expect(applyStandardMethodWaiver(off, [{ code: "standard", freeShippingThreshold: 1500 }]).freeDeliveryThreshold).toBeNull();
  });
});

describe("feature settings mapping", () => {
  it("accepts https links only", () => {
    expect(safeHttpsUrl("https://m.me/kroybela")).toBe("https://m.me/kroybela");
    expect(safeHttpsUrl("http://m.me/kroybela")).toBeNull();
    expect(safeHttpsUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpsUrl("not a url")).toBeNull();
  });

  it("normalises WhatsApp numbers and phones", () => {
    expect(normalizeWhatsApp("+880 1700-000000")).toBe("8801700000000");
    expect(normalizeWhatsApp("01700000000x")).toBeNull();
    expect(normalizePhone("+880 1700 000000")).toBe("+8801700000000");
    expect(normalizePhone("12")).toBeNull();
  });

  it("keeps the welcome offer off when the API does not send one (production)", () => {
    const mapped = mapFeatureSettings({ freeDeliveryThreshold: 2000 });
    expect(mapped.freeDeliveryThreshold).toBe(2000);
    expect(mapped.welcomeOffer.enabled).toBe(false);
  });

  it("maps an owner-set welcome offer and switches free delivery off with null", () => {
    const mapped = mapFeatureSettings({
      freeDeliveryThreshold: null,
      welcomeOffer: { enabled: true, couponCode: "welcome10", headline: "স্বাগতম", body: "" },
      festivalTheme: "eid",
      deliveryEstimates: { insideDhaka: { minDays: 2, maxDays: 1 } },
    });
    expect(mapped.freeDeliveryThreshold).toBeNull();
    expect(mapped.welcomeOffer).toMatchObject({ enabled: true, couponCode: "WELCOME10", headline: "স্বাগতম" });
    expect(mapped.festivalTheme).toBe("eid");
    // invalid range falls back to the default
    expect(mapped.deliveryEstimates.insideDhaka).toEqual({ minDays: 1, maxDays: 2 });
  });

  it("uses an unknown festival value as none", () => {
    expect(mapFeatureSettings({ festivalTheme: "diwali" }).festivalTheme).toBe("none");
  });

  it("demo defaults show the demo coupon", () => {
    expect(defaultFeatureSettings(true).welcomeOffer.couponCode).toBe("BAJAR10");
    expect(defaultFeatureSettings(false).welcomeOffer.enabled).toBe(false);
  });
});
