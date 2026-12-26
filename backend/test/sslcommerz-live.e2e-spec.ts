/**
 * OPT-IN test against the REAL SSLCommerz SANDBOX (https://sandbox.sslcommerz.com). No real money.
 * Runs only with SSLCOMMERZ_LIVE_SANDBOX=1 AND sandbox credentials present (shell env or backend/.env):
 *   SSLCOMMERZ_LIVE_SANDBOX=1 npx jest --config test/jest-e2e.config.cjs test/sslcommerz-live.e2e-spec.ts
 * Credentials are never printed. Live (production) host is refused: SSLCOMMERZ_SANDBOX must not be "false".
 * Completing a payment needs a browser on the hosted page, so this checks: session init returns a hosted
 * page URL, the transaction query knows nothing paid for a fresh tran_id, and a bogus val_id is not valid.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { SslcommerzPaymentProvider } from "../src/modules/payments/providers/sslcommerz.provider";

const envFile = join(__dirname, "..", ".env");
if (process.env.SSLCOMMERZ_LIVE_SANDBOX === "1" && existsSync(envFile)) process.loadEnvFile(envFile);
const enabled =
  process.env.SSLCOMMERZ_LIVE_SANDBOX === "1" &&
  !!process.env.SSLCOMMERZ_STORE_ID &&
  !!process.env.SSLCOMMERZ_STORE_PASSWORD &&
  (process.env.SSLCOMMERZ_SANDBOX ?? "true").toLowerCase() !== "false";

(enabled ? describe : describe.skip)("SSLCommerz live sandbox (opt-in)", () => {
  const p = new SslcommerzPaymentProvider();

  beforeAll(() => {
    // Session init only needs syntactically valid callback URLs; nothing calls back into this test.
    if (!process.env.PAYMENT_CALLBACK_BASE_URL) process.env.PAYMENT_CALLBACK_BASE_URL = "https://callback.example.test";
    delete process.env.SSLCOMMERZ_ALLOW_LIVE;
    expect(p.availability().enabled).toBe(true);
    expect(p.isSandbox).toBe(true);
  });

  it("creates a hosted checkout session", async () => {
    const orderNumber = `KB-T${Date.now().toString().slice(-8)}`;
    const r = await p.initiate({
      paymentId: randomUUID(),
      orderNumber,
      amountPaisa: 10_000,
      currency: "BDT",
      itemCount: 1,
      customer: { name: "Sandbox Tester", email: "sandbox@example.test", phone: "01700000000" },
      address: {
        fullName: "Sandbox Tester",
        phone: "01700000000",
        addressLine: "House 1, Road 1",
        upazila: "Dhanmondi",
        district: "Dhaka",
        division: "Dhaka",
        postalCode: "1205",
      },
    });
    expect(r.status).toBe("PENDING");
    expect(r.redirectUrl).toMatch(/^https:\/\/sandbox\.sslcommerz\.com\//);
    expect(r.providerRef).toBe(`${orderNumber}-A1`);
    // Nothing has been paid for this new tran_id.
    expect((await p.fetchStatus("x", r.providerRef)).status).toBe("PENDING");
  }, 60_000);

  it("does not accept a made-up val_id", async () => {
    const v = await p.validate(`bogus${Date.now()}`, "KB-NOPE-A1");
    expect(v.status).not.toBe("PAID");
  }, 60_000);
});
