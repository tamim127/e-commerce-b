import { describe, expect, it } from "vitest";
import { checkoutSchema, shippingCost, BD_PHONE } from "@/lib/checkout";

const base = {
  fullName: "রাফি আহমেদ",
  phone: "01712345678",
  email: "rafi@example.com",
  division: "ঢাকা",
  district: "ঢাকা",
  upazila: "মিরপুর",
  addressLine: "বাড়ি ১২, রোড ৫, ব্লক সি, মিরপুর-১০",
  deliveryMethod: "standard",
  paymentMethod: "cod",
  walletNumber: "",
  cardLast4: "",
  cardholderName: "",
} as const;

describe("BD_PHONE", () => {
  it("accepts 013–019 mobile numbers", () => {
    expect(BD_PHONE.test("01312345678")).toBe(true);
    expect(BD_PHONE.test("01912345678")).toBe(true);
  });

  it("rejects other prefixes and wrong lengths", () => {
    expect(BD_PHONE.test("01212345678")).toBe(false);
    expect(BD_PHONE.test("0171234567")).toBe(false);
    expect(BD_PHONE.test("+8801712345678")).toBe(false);
  });
});

describe("checkoutSchema", () => {
  it("accepts a complete cash-on-delivery order", () => {
    expect(checkoutSchema.safeParse(base).success).toBe(true);
  });

  it("rejects a bad phone number and an empty address line", () => {
    const result = checkoutSchema.safeParse({ ...base, phone: "12345", addressLine: "short" });
    expect(result.success).toBe(false);
    const paths = result.success ? [] : result.error.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["phone", "addressLine"]));
  });

  it("requires a wallet number for bKash and Nagad", () => {
    expect(checkoutSchema.safeParse({ ...base, paymentMethod: "bkash" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, paymentMethod: "nagad", walletNumber: "01812345678" }).success).toBe(true);
  });

  it("requires only the last four card digits, never a full card number", () => {
    expect(checkoutSchema.safeParse({ ...base, paymentMethod: "card", cardLast4: "4242", cardholderName: "রাফি" }).success).toBe(true);
    expect(checkoutSchema.safeParse({ ...base, paymentMethod: "card", cardLast4: "42424242", cardholderName: "রাফি" }).success).toBe(false);
  });
});

describe("shippingCost", () => {
  it("charges standard delivery below the threshold and nothing above it", () => {
    expect(shippingCost("standard", 1000, 1500)).toBe(60);
    expect(shippingCost("standard", 1500, 1500)).toBe(0);
  });

  it("charges a flat express fee and nothing for pickup", () => {
    expect(shippingCost("express", 100, 1500)).toBe(150);
    expect(shippingCost("pickup", 100, 1500)).toBe(0);
  });
});
