import { canTransitionPayment, isPaidLike, sourceMayApply, statusAfterRefund } from "./payment-state-machine";
import { safeEqualString, sandboxPageToken, signPayload, verifySignature } from "./webhook-signature";
import { SandboxPaymentProvider, SANDBOX_SIGNATURE_HEADER } from "../providers/sandbox.provider";
import {
  BkashPaymentProvider,
  NagadPaymentProvider,
  SslcommerzPaymentProvider,
  StripePaymentProvider,
} from "../providers/disabled.providers";
import { CodPaymentProvider } from "../providers/cod.provider";
import { ProviderUnavailableError, WebhookVerificationError } from "../providers/payment-provider";

describe("payment state machine", () => {
  it("follows the documented transitions", () => {
    expect(canTransitionPayment("PENDING", "PAID")).toBe(true);
    expect(canTransitionPayment("PENDING", "AUTHORIZED")).toBe(true);
    expect(canTransitionPayment("AUTHORIZED", "PAID")).toBe(true);
    expect(canTransitionPayment("PENDING", "FAILED")).toBe(true);
    expect(canTransitionPayment("FAILED", "PENDING")).toBe(true);
    expect(canTransitionPayment("PAID", "REFUNDED")).toBe(true);
    expect(canTransitionPayment("PAID", "PARTIALLY_REFUNDED")).toBe(true);
    expect(canTransitionPayment("PARTIALLY_REFUNDED", "REFUNDED")).toBe(true);
  });

  it("forbids impossible moves", () => {
    expect(canTransitionPayment("FAILED", "PAID")).toBe(false);
    expect(canTransitionPayment("PAID", "FAILED")).toBe(false);
    expect(canTransitionPayment("PAID", "PENDING")).toBe(false);
    expect(canTransitionPayment("REFUNDED", "PAID")).toBe(false);
    expect(canTransitionPayment("PENDING", "REFUNDED")).toBe(false);
    expect(canTransitionPayment("CANCELLED", "PAID")).toBe(false);
  });

  it("only verified sources may mark PAID/AUTHORIZED", () => {
    expect(sourceMayApply("PAID", "WEBHOOK")).toBe(true);
    expect(sourceMayApply("PAID", "STATUS_FETCH")).toBe(true);
    expect(sourceMayApply("PAID", "COD_COLLECTION")).toBe(true);
    expect(sourceMayApply("PAID", "ADMIN")).toBe(false);
    expect(sourceMayApply("PAID", "SYSTEM")).toBe(false);
    expect(sourceMayApply("AUTHORIZED", "ADMIN")).toBe(false);
    expect(sourceMayApply("FAILED", "SYSTEM")).toBe(true);
  });

  it("computes refund status and validates amounts", () => {
    expect(statusAfterRefund(1000, 0, 400)).toBe("PARTIALLY_REFUNDED");
    expect(statusAfterRefund(1000, 400, 600)).toBe("REFUNDED");
    expect(() => statusAfterRefund(1000, 400, 601)).toThrow(RangeError);
    expect(() => statusAfterRefund(1000, 0, 0)).toThrow(RangeError);
    expect(isPaidLike("PARTIALLY_REFUNDED")).toBe(true);
    expect(isPaidLike("PENDING")).toBe(false);
  });
});

describe("webhook signatures", () => {
  const secret = "test-secret-0123456789";
  const body = '{"id":"evt_1"}';
  const now = 1_800_000_000;

  it("accepts a valid signature", () => {
    expect(verifySignature(secret, body, signPayload(secret, body, now), now + 10)).toEqual({ ok: true });
  });

  it("rejects tampering, wrong secret, staleness and garbage", () => {
    const header = signPayload(secret, body, now);
    expect(verifySignature(secret, body + " ", header, now)).toEqual({ ok: false, reason: "MISMATCH" });
    expect(verifySignature("another-secret-xxxxxxx", body, header, now)).toEqual({ ok: false, reason: "MISMATCH" });
    expect(verifySignature(secret, body, header, now + 301)).toEqual({ ok: false, reason: "STALE" });
    expect(verifySignature(secret, body, undefined, now)).toEqual({ ok: false, reason: "MISSING" });
    expect(verifySignature(secret, body, "t=abc,v1=zz", now)).toEqual({ ok: false, reason: "MALFORMED" });
    expect(verifySignature(secret, body, `t=${now},v1=${"0".repeat(64)}`, now)).toEqual({ ok: false, reason: "MISMATCH" });
  });

  it("binds sandbox page tokens to a payment", () => {
    expect(sandboxPageToken(secret, "a")).toBe(sandboxPageToken(secret, "a"));
    expect(sandboxPageToken(secret, "a")).not.toBe(sandboxPageToken(secret, "b"));
    expect(safeEqualString("abc", "abc")).toBe(true);
    expect(safeEqualString("abc", "abd")).toBe(false);
    expect(safeEqualString("abc", "ab")).toBe(false);
  });
});

describe("payment providers", () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  function enableSandbox() {
    process.env.NODE_ENV = "test";
    process.env.PAYMENT_SANDBOX_ENABLED = "true";
    process.env.PAYMENT_SANDBOX_SECRET = "sandbox-secret-for-tests-123";
  }

  it("sandbox is disabled unless explicitly enabled, and never in production", () => {
    const p = new SandboxPaymentProvider();
    process.env.PAYMENT_SANDBOX_ENABLED = "false";
    expect(p.availability()).toMatchObject({ enabled: false, reason: "DISABLED" });
    enableSandbox();
    expect(p.availability().enabled).toBe(true);
    process.env.PAYMENT_SANDBOX_SECRET = "short";
    expect(p.availability()).toMatchObject({ enabled: false, reason: "NOT_CONFIGURED" });
    enableSandbox();
    process.env.NODE_ENV = "production";
    expect(p.availability()).toMatchObject({ enabled: false, reason: "DISABLED_IN_PRODUCTION" });
    return expect(
      p.initiate({ paymentId: "x", orderNumber: "KB-1", amountPaisa: 1, currency: "BDT", customer: { name: "a", phone: "01700000000" } }),
    ).rejects.toBeInstanceOf(ProviderUnavailableError);
  });

  it("sandbox initiate -> signed event -> verified webhook round trip", async () => {
    enableSandbox();
    const p = new SandboxPaymentProvider();
    const init = await p.initiate({
      paymentId: "pay-1",
      orderNumber: "KB-1",
      amountPaisa: 5000,
      currency: "BDT",
      customer: { name: "a", phone: "01700000000" },
    });
    expect(init.status).toBe("PENDING");
    expect(init.redirectUrl).toMatch(/^\/api\/v1\/payments\/sandbox\/pay-1\?token=/);
    expect(await p.fetchStatus("pay-1", init.providerRef)).toMatchObject({ status: "PENDING" });

    const signed = p.buildSignedEvent("pay-1", "PAID", 5000);
    const ev = p.verifyWebhook({ headers: signed.headers, rawBody: signed.rawBody });
    expect(ev).toMatchObject({ paymentId: "pay-1", status: "PAID", amountPaisa: 5000, eventId: signed.event.id });
    expect(await p.fetchStatus("pay-1", init.providerRef)).toMatchObject({ status: "PAID" });

    expect(() => p.verifyWebhook({ headers: signed.headers, rawBody: signed.rawBody.replace("5000", "1") })).toThrow(
      WebhookVerificationError,
    );
    expect(() => p.verifyWebhook({ headers: {}, rawBody: signed.rawBody })).toThrow(WebhookVerificationError);
    const forged = signPayload("forged-secret-0000000000", signed.rawBody, Math.floor(Date.now() / 1000));
    expect(() => p.verifyWebhook({ headers: { [SANDBOX_SIGNATURE_HEADER]: forged }, rawBody: signed.rawBody })).toThrow(
      WebhookVerificationError,
    );
  });

  it("real gateways report NOT_CONFIGURED with required env names and refuse to act", async () => {
    for (const p of [
      new StripePaymentProvider(),
      new SslcommerzPaymentProvider(),
      new BkashPaymentProvider(),
      new NagadPaymentProvider(),
    ]) {
      const a = p.availability();
      expect(a).toMatchObject({ enabled: false, reason: "NOT_CONFIGURED" });
      expect(a.requiredEnv.length).toBeGreaterThan(0);
      await expect(p.initiate()).rejects.toBeInstanceOf(ProviderUnavailableError);
      await expect(p.refund()).rejects.toBeInstanceOf(ProviderUnavailableError);
      expect(() => p.verifyWebhook()).toThrow(WebhookVerificationError);
    }
  });

  it("COD is active and stays PENDING", async () => {
    const p = new CodPaymentProvider();
    expect(p.availability().enabled).toBe(true);
    expect(await p.initiate()).toEqual({ status: "PENDING" });
  });
});
