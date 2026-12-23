import { describe, expect, it } from "vitest";
import { buildPayload, normaliseDigits, parseField, SETTINGS_GROUPS, toDraft, type SettingsValues } from "./settings-form";

const initial: SettingsValues = {
  storeName: "",
  freeDeliveryThreshold: 1500,
  welcomeOfferEnabled: true,
  welcomeOfferCouponCode: "WELCOME10",
  chatWhatsappNumber: "",
  chatMessengerUrl: "",
  deliveryInsideDhakaMinDays: 1,
  deliveryInsideDhakaMaxDays: 2,
  deliveryOutsideDhakaMinDays: 3,
  deliveryOutsideDhakaMaxDays: 5,
  festivalTheme: "none",
  lowStockThreshold: 5,
  highValueOrderThreshold: 10000,
};

describe("settings form model", () => {
  it("covers every v2 key the API exposes", () => {
    const keys = SETTINGS_GROUPS.flatMap((g) => g.fields.map((f) => f.key));
    for (const k of Object.keys(initial)) expect(keys).toContain(k);
  });

  it("round-trips values through the draft", () => {
    const d = toDraft({ ...initial, freeDeliveryThreshold: null });
    expect(d.freeDeliveryThreshold).toBe("");
    expect(d.welcomeOfferEnabled).toBe("true");
    expect(d.lowStockThreshold).toBe("5");
  });

  it("sends only changed keys with API types", () => {
    const d = { ...toDraft(initial), lowStockThreshold: "৮", welcomeOfferEnabled: "false", freeDeliveryThreshold: "", festivalTheme: "eid", storeName: "  " };
    const r = buildPayload(d, initial);
    expect(r.errors).toEqual({});
    expect(r.body).toEqual({ lowStockThreshold: 8, welcomeOfferEnabled: false, freeDeliveryThreshold: null, festivalTheme: "eid" });
  });

  it("normalises WhatsApp numbers and coupon codes", () => {
    expect(parseField("chatWhatsappNumber", "+880 1712-345678")).toEqual({ value: "8801712345678" });
    expect(parseField("welcomeOfferCouponCode", " welcome10 ")).toEqual({ value: "WELCOME10" });
    expect(normaliseDigits("১২৩")).toBe("123");
  });

  it("rejects bad values before sending", () => {
    const r = buildPayload(
      { ...toDraft(initial), chatWhatsappNumber: "01712345678", chatMessengerUrl: "http://m.me/x", lowStockThreshold: "", highValueOrderThreshold: "1.5", welcomeOfferCouponCode: "bad code" },
      initial,
    );
    expect(Object.keys(r.errors).sort()).toEqual(["chatMessengerUrl", "chatWhatsappNumber", "highValueOrderThreshold", "lowStockThreshold", "welcomeOfferCouponCode"]);
  });

  it("checks delivery ranges on the merged values", () => {
    expect(buildPayload({ ...toDraft(initial), deliveryOutsideDhakaMaxDays: "2" }, initial).errors).toHaveProperty("deliveryOutsideDhakaMaxDays");
    expect(buildPayload({ ...toDraft(initial), deliveryInsideDhakaMinDays: "3" }, initial).errors).toHaveProperty("deliveryInsideDhakaMaxDays");
    expect(buildPayload({ ...toDraft(initial), deliveryInsideDhakaMinDays: "2" }, initial).errors).toEqual({});
  });
});
