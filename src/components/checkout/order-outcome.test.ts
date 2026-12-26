import { describe, expect, it } from "vitest";
import { orderOutcome } from "./order-outcome";

const online = { paymentMethod: "sslcommerz" } as const;

describe("orderOutcome (checkout result follows the server status)", () => {
  it("failed payment on an order awaiting payment: problem heading + retry (KB-261223-CZQ2SS case)", () => {
    const o = orderOutcome({ ...online, orderStatus: "pending", payment: "failed" });
    expect(o).toMatchObject({ tone: "problem", heading: "পেমেন্ট সম্পন্ন হয়নি", canRetryPayment: true });
    expect(o.heading).not.toContain("গ্রহণ করা হয়েছে");
  });
  it("failed payment on an order no longer awaiting payment: no retry", () => {
    expect(orderOutcome({ ...online, orderStatus: "confirmed", payment: "failed" }).canRetryPayment).toBe(false);
  });
  it("cancelled payment can be retried while the order awaits payment", () => {
    expect(orderOutcome({ ...online, orderStatus: "pending", payment: "cancelled" })).toMatchObject({ heading: "পেমেন্ট বাতিল হয়েছে", canRetryPayment: true });
  });
  it("paid: success", () => {
    expect(orderOutcome({ ...online, orderStatus: "confirmed", payment: "paid" })).toMatchObject({ tone: "success", heading: "পেমেন্ট সম্পন্ন, অর্ডার নিশ্চিত হয়েছে", canRetryPayment: false });
  });
  it("pending, authorized or not yet read: waiting, no success claim", () => {
    for (const payment of ["pending", "authorized", undefined] as const) {
      expect(orderOutcome({ ...online, orderStatus: "pending", payment })).toMatchObject({ tone: "waiting", canRetryPayment: false });
    }
  });
  it("cancelled order wins over payment state", () => {
    expect(orderOutcome({ ...online, orderStatus: "cancelled", payment: "failed" })).toMatchObject({ heading: "অর্ডারটি বাতিল হয়েছে", canRetryPayment: false });
  });
  it("cash on delivery and demo keep the original 'order received' heading", () => {
    expect(orderOutcome({ paymentMethod: "cod", orderStatus: "confirmed", payment: "pending" }).heading).toBe("আপনার অর্ডার গ্রহণ করা হয়েছে");
    expect(orderOutcome({ ...online, orderStatus: "pending", demo: true }).tone).toBe("success");
  });
  it("refunds are not shown as success", () => {
    expect(orderOutcome({ ...online, orderStatus: "returned", payment: "refunded" }).tone).toBe("waiting");
  });

  it("send money (bKash / Nagad / Rocket): waiting while staff check the TrxID, a retry hint when rejected, success once paid", () => {
    for (const paymentMethod of ["bkash", "nagad", "rocket"]) {
      const waiting = orderOutcome({ paymentMethod, orderStatus: "pending", payment: "pending" });
      expect(waiting).toMatchObject({ tone: "waiting", canRetryPayment: false });
      expect(waiting.heading).toContain("যাচাই");
      expect(orderOutcome({ paymentMethod, orderStatus: "pending", payment: "pending", locale: "en" }).heading).toBe("Payment details received, we are checking them");
      expect(orderOutcome({ paymentMethod, orderStatus: "pending", payment: "failed" })).toMatchObject({ tone: "problem", canRetryPayment: false });
      expect(orderOutcome({ paymentMethod, orderStatus: "confirmed", payment: "paid" })).toMatchObject({ tone: "success" });
    }
  });
});
