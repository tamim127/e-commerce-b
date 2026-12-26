import { describe, expect, it } from "vitest";
import { canReconcilePayment, describeReconcile, isRiskHeld, RECONCILE_PERMISSIONS, refundableAmount, type OrderPayment, type ReconcileResult } from "./sales-types";
import { can } from "./permissions";

const label = (s: string) => `[${s}]`;
const base: ReconcileResult = { checkedAt: "2026-12-23T10:00:00.000Z", local: "PENDING", remote: { status: "PAID" }, match: false, applied: null, refunds: [] };

describe("payment reconcile helpers", () => {
  it("treats only an SSLCommerz AUTHORIZED payment as a risk hold", () => {
    expect(isRiskHeld({ provider: "SSLCOMMERZ", status: "AUTHORIZED" })).toBe(true);
    expect(isRiskHeld({ provider: "SSLCOMMERZ", status: "PAID" })).toBe(false);
    expect(isRiskHeld({ provider: "SSLCOMMERZ", status: "PENDING" })).toBe(false);
    expect(isRiskHeld({ provider: "SANDBOX", status: "AUTHORIZED" })).toBe(false);
  });

  it("offers reconcile for gateway payments but not COD", () => {
    expect(canReconcilePayment({ provider: "SSLCOMMERZ" })).toBe(true);
    expect(canReconcilePayment({ provider: "SANDBOX" })).toBe(true);
    expect(canReconcilePayment({ provider: "COD" })).toBe(false);
  });

  it("needs both payments:read and orders:write", () => {
    expect(can({ permissions: ["payments:read", "orders:write"] }, ...RECONCILE_PERMISSIONS)).toBe(true);
    expect(can({ permissions: ["*"] }, ...RECONCILE_PERMISSIONS)).toBe(true);
    expect(can({ permissions: ["orders:read", "orders:write"] }, ...RECONCILE_PERMISSIONS)).toBe(false);
    expect(can({ permissions: ["payments:read", "orders:read"] }, ...RECONCILE_PERMISSIONS)).toBe(false);
  });

  it("describes an applied change, a match, a mismatch and an unknown remote", () => {
    expect(describeReconcile({ ...base, applied: { status: "PAID", changed: true } }, label)).toBe("গেটওয়ে: [PAID] · অবস্থা হালনাগাদ হয়েছে: [PAID]।");
    expect(describeReconcile({ ...base, local: "PAID", match: true }, label)).toBe("গেটওয়ে: [PAID] · স্থানীয় অবস্থার সাথে মিলেছে।");
    expect(describeReconcile({ ...base, remote: { status: "FAILED" }, applied: { status: "PENDING", changed: false } }, label)).toBe("গেটওয়ে: [FAILED] · স্থানীয় অবস্থা [PENDING] অপরিবর্তিত।");
    expect(describeReconcile({ ...base, remote: { status: "UNKNOWN", error: "timeout" } }, label)).toBe("গেটওয়ে থেকে অবস্থা জানা যায়নি (timeout)।");
    expect(describeReconcile({ ...base, local: "PAID", match: true, refunds: [{ id: "r1", status: "SUCCEEDED" }] }, label)).toContain("রিফান্ড যাচাই: 1টি");
  });
});

describe("refundableAmount", () => {
  const pay = (status: string, amount: number, refundedAmount = 0): OrderPayment => ({ id: status, provider: "SANDBOX", method: "sandbox", status, amount, refundedAmount, attempt: 1, paidAt: null, failureMessage: null, createdAt: "" });
  it("sums paid minus refunded over paid payments only", () => {
    expect(refundableAmount([pay("PAID", 1000.5, 100.25), pay("FAILED", 500), pay("PARTIALLY_REFUNDED", 200, 50)])).toBe(1050.25);
    expect(refundableAmount([pay("AUTHORIZED", 300)])).toBe(0);
  });
});
