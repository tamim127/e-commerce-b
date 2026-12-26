import { createHash } from "node:crypto";
import { WebhookVerificationError, ProviderUnavailableError } from "./payment-provider";
import {
  SSLCZ_SANDBOX_HOST,
  SslcommerzPaymentProvider,
  checkVerifySign,
  matchVerifySign,
  interpretValidation,
  parseBody,
  pickSafe,
  tranIdFor,
} from "./sslcommerz.provider";

const STORE_ID = "teststore0001";
const STORE_PASS = "test-store-pass@ssl";
const md5 = (s: string) => createHash("md5").update(s).digest("hex");

type Call = { url: string; init?: RequestInit };

/** Fake SSLCommerz gateway: routes by path, records every call. */
function fakeGateway(routes: Record<string, (url: URL, body?: URLSearchParams) => unknown>) {
  const calls: Call[] = [];
  const impl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url: url.toString(), init });
    const key = Object.keys(routes).find((k) => url.pathname.endsWith(k));
    if (!key) return new Response("not found", { status: 404 });
    const body = typeof init?.body === "string" ? new URLSearchParams(init.body) : undefined;
    return new Response(JSON.stringify(routes[key](url, body)), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { impl, calls };
}

describe("SSLCommerz provider", () => {
  const env = { ...process.env };
  let p: SslcommerzPaymentProvider;

  beforeEach(() => {
    process.env.SSLCOMMERZ_STORE_ID = STORE_ID;
    process.env.SSLCOMMERZ_STORE_PASSWORD = STORE_PASS;
    process.env.SSLCOMMERZ_SANDBOX = "true";
    process.env.PAYMENT_CALLBACK_BASE_URL = "https://api.example.test/";
    delete process.env.SSLCOMMERZ_ALLOW_LIVE;
    p = new SslcommerzPaymentProvider();
  });
  afterEach(() => {
    process.env = { ...env };
  });

  describe("configuration", () => {
    it("is NOT_CONFIGURED without credentials or callback base", () => {
      delete process.env.SSLCOMMERZ_STORE_PASSWORD;
      expect(p.availability()).toMatchObject({ enabled: false, reason: "NOT_CONFIGURED" });
      process.env.SSLCOMMERZ_STORE_PASSWORD = STORE_PASS;
      process.env.PAYMENT_CALLBACK_BASE_URL = "not a url";
      expect(p.availability()).toMatchObject({ enabled: false, reason: "NOT_CONFIGURED" });
    });

    it("refuses the live host unless explicitly allowed", async () => {
      process.env.SSLCOMMERZ_SANDBOX = "false";
      expect(p.availability()).toMatchObject({ enabled: false, reason: "LIVE_NOT_ALLOWED" });
      await expect(p.fetchStatus("x", "KB-1-A1")).rejects.toBeInstanceOf(ProviderUnavailableError);
    });

    it("uses the sandbox host by default and never exposes the password in availability", () => {
      const a = p.availability();
      expect(a.enabled).toBe(true);
      expect(p.isSandbox).toBe(true);
      expect(JSON.stringify(a)).not.toContain(STORE_PASS);
    });
  });

  describe("initiate", () => {
    it("posts a v4 session with callbacks to our backend and returns the gateway URL", async () => {
      const gw = fakeGateway({
        "/gwprocess/v4/api.php": () => ({
          status: "SUCCESS",
          sessionkey: "S1",
          GatewayPageURL: "https://sandbox.sslcommerz.com/EasyCheckOut/abc",
        }),
      });
      p.fetchImpl = gw.impl;
      const r = await p.initiate({
        paymentId: "pay-uuid",
        orderNumber: "KB-261223-7QK2M9",
        amountPaisa: 76050,
        currency: "BDT",
        attempt: 2,
        itemCount: 3,
        customer: { name: "রহিম", email: "r@example.test", phone: "01712345678" },
        address: { fullName: "রহিম", phone: "01712345678", addressLine: "বাড়ি ১২", upazila: "ধানমন্ডি", district: "ঢাকা", division: "ঢাকা" },
      });
      expect(r).toEqual({
        status: "PENDING",
        providerRef: "KB-261223-7QK2M9-A2",
        redirectUrl: "https://sandbox.sslcommerz.com/EasyCheckOut/abc",
      });
      expect(gw.calls[0].url).toBe(`${SSLCZ_SANDBOX_HOST}/gwprocess/v4/api.php`);
      const sent = new URLSearchParams(String(gw.calls[0].init?.body));
      expect(sent.get("total_amount")).toBe("760.50");
      expect(sent.get("currency")).toBe("BDT");
      expect(sent.get("tran_id")).toBe("KB-261223-7QK2M9-A2");
      expect(sent.get("success_url")).toBe("https://api.example.test/api/v1/payments/sslcommerz/return/success");
      expect(sent.get("ipn_url")).toBe("https://api.example.test/api/v1/payments/webhooks/sslcommerz");
      expect(sent.get("num_of_item")).toBe("3");
      expect(sent.get("value_a")).toBe("pay-uuid");
    });

    it("fails without leaking the password when the gateway refuses", async () => {
      p.fetchImpl = fakeGateway({
        "/gwprocess/v4/api.php": () => ({ status: "FAILED", failedreason: "Store Credential Error Or Store is De-active" }),
      }).impl;
      const err = await p
        .initiate({ paymentId: "x", orderNumber: "KB-1", amountPaisa: 100, currency: "BDT", customer: { name: "a", phone: "01700000000" } })
        .catch((e: Error) => e);
      expect(err).toBeInstanceOf(Error);
      expect((err as Error).message).toContain("Store Credential Error");
      expect((err as Error).message).not.toContain(STORE_PASS);
    });

    it("network errors do not include the request URL (which carries store_passwd on GET APIs)", async () => {
      p.fetchImpl = (async () => {
        throw new TypeError(`fetch failed for https://x?store_passwd=${STORE_PASS}`);
      }) as typeof fetch;
      const err = (await p.fetchStatus("x", "KB-1-A1").catch((e: Error) => e)) as Error;
      expect(err.message).toBe("SSLCommerz transaction-query request failed (TypeError)");
    });
  });

  describe("validation semantics", () => {
    const ok = {
      status: "VALID",
      tran_id: "T1",
      val_id: "V1",
      currency_type: "BDT",
      currency_amount: "760.00",
      amount: "760.00",
      bank_tran_id: "B1",
      risk_level: "0",
    };

    it("VALID/VALIDATED + same tran_id + BDT = PAID with the amount", () => {
      expect(interpretValidation(ok, "T1")).toMatchObject({ status: "PAID", amountPaisa: 76000, meta: { valId: "V1", bankTranId: "B1" } });
      expect(interpretValidation({ ...ok, status: "VALIDATED" }, "T1").status).toBe("PAID");
    });

    it("never PAID for another tran_id, another currency, invalid or unknown status", () => {
      expect(interpretValidation(ok, "OTHER")).toMatchObject({ status: "PENDING", note: "TRAN_ID_MISMATCH" });
      expect(interpretValidation({ ...ok, currency_type: "USD" }, "T1")).toMatchObject({ status: "PENDING", note: "CURRENCY_USD" });
      expect(interpretValidation({ ...ok, status: "INVALID_TRANSACTION" }, "T1").status).toBe("FAILED");
      expect(interpretValidation({ ...ok, status: "" }, "T1").status).toBe("PENDING");
      expect(interpretValidation({ ...ok, currency_amount: "abc", amount: "abc" }, "T1")).toMatchObject({
        status: "PENDING",
        note: "AMOUNT_UNPARSEABLE",
      });
    });

    it("risk_level=1 is held (AUTHORIZED) unless staff accept the risk", () => {
      expect(interpretValidation({ ...ok, risk_level: "1" }, "T1")).toMatchObject({ status: "AUTHORIZED", note: "RISK_HOLD" });
      expect(interpretValidation({ ...ok, risk_level: "1" }, "T1", { acceptRisk: true }).status).toBe("PAID");
    });
  });

  describe("IPN", () => {
    const validation = (over: Record<string, unknown> = {}) => ({
      "/validationserverAPI.php": (url: URL) => ({
        status: "VALID",
        tran_id: "KB-1-A1",
        val_id: url.searchParams.get("val_id"),
        currency_type: "BDT",
        currency_amount: "500.00",
        bank_tran_id: "BANK1",
        risk_level: "0",
        ...over,
      }),
    });

    function signedIpn(fields: Record<string, string>): string {
      const keys = Object.keys(fields);
      const data: Record<string, string> = { ...fields, store_passwd: md5(STORE_PASS) };
      const sign = md5(
        Object.keys(data)
          .sort()
          .map((k) => `${k}=${data[k]}`)
          .join("&"),
      );
      return new URLSearchParams({ ...fields, verify_sign: sign, verify_key: keys.join(",") }).toString();
    }

    it("confirms a successful IPN only through the validation API", async () => {
      const gw = fakeGateway(validation());
      p.fetchImpl = gw.impl;
      const ev = await p.verifyWebhook({
        headers: {},
        rawBody: signedIpn({ status: "VALID", tran_id: "KB-1-A1", val_id: "VAL9", amount: "1.00" }),
      });
      expect(ev).toMatchObject({
        eventId: "val:VAL9",
        providerRef: "KB-1-A1",
        status: "PAID",
        amountPaisa: 50000,
        meta: { bankTranId: "BANK1" },
      });
      expect(gw.calls).toHaveLength(1);
      expect(new URL(gw.calls[0].url).searchParams.get("val_id")).toBe("VAL9");
    });

    it("rejects a bad verify_sign without calling the gateway", async () => {
      const gw = fakeGateway(validation());
      p.fetchImpl = gw.impl;
      const raw = signedIpn({ status: "VALID", tran_id: "KB-1-A1", val_id: "V" }).replace(
        /verify_sign=[0-9a-f]+/,
        `verify_sign=${"0".repeat(32)}`,
      );
      await expect(p.verifyWebhook({ headers: {}, rawBody: raw })).rejects.toBeInstanceOf(WebhookVerificationError);
      expect(gw.calls).toHaveLength(0);
    });

    it("an unsigned IPN claiming VALID is still only as good as the validation API says", async () => {
      p.fetchImpl = fakeGateway(validation({ status: "INVALID_TRANSACTION" })).impl;
      const ev = await p.verifyWebhook({ headers: {}, rawBody: "status=VALID&tran_id=KB-1-A1&val_id=FAKE&amount=500.00" });
      expect(ev.status).toBe("FAILED");
    });

    it("a FAILED IPN is confirmed by the transaction query", async () => {
      p.fetchImpl = fakeGateway({
        "/merchantTransIDvalidationAPI.php": () => ({
          APIConnect: "DONE",
          no_of_trans_found: 1,
          element: [{ status: "FAILED", tran_id: "KB-1-A1" }],
        }),
      }).impl;
      const ev = await p.verifyWebhook({ headers: {}, rawBody: "status=FAILED&tran_id=KB-1-A1" });
      expect(ev).toMatchObject({ status: "FAILED", providerRef: "KB-1-A1" });
    });

    it("requires a tran_id", async () => {
      await expect(p.verifyWebhook({ headers: {}, rawBody: "status=VALID" })).rejects.toBeInstanceOf(WebhookVerificationError);
    });
  });

  describe("status query, refunds", () => {
    it("transaction query re-validates the VALID element", async () => {
      const gw = fakeGateway({
        "/merchantTransIDvalidationAPI.php": () => ({
          APIConnect: "DONE",
          element: [{ status: "VALID", val_id: "V7", tran_id: "KB-1-A1" }],
        }),
        "/validationserverAPI.php": () => ({
          status: "VALIDATED",
          tran_id: "KB-1-A1",
          currency_type: "BDT",
          currency_amount: "10.00",
          bank_tran_id: "B7",
          val_id: "V7",
        }),
      });
      p.fetchImpl = gw.impl;
      expect(await p.fetchStatus("pay", "KB-1-A1")).toMatchObject({ status: "PAID", amountPaisa: 1000, eventId: "val:V7" });
      const q = new URL(gw.calls[0].url).searchParams;
      expect(q.get("tran_id")).toBe("KB-1-A1");
      expect(q.get("format")).toBe("json");
    });

    it("pending when nothing is found", async () => {
      p.fetchImpl = fakeGateway({ "/merchantTransIDvalidationAPI.php": () => ({ APIConnect: "DONE", no_of_trans_found: 0 }) }).impl;
      expect((await p.fetchStatus("pay", "KB-1-A1")).status).toBe("PENDING");
    });

    it("refund uses bank_tran_id and is PENDING until the refund query says refunded", async () => {
      const gw = fakeGateway({
        "/merchantTransIDvalidationAPI.php": (url) =>
          url.searchParams.get("refund_ref_id")
            ? { APIConnect: "DONE", status: "refunded", refund_ref_id: "R1" }
            : { APIConnect: "DONE", status: "success", refund_ref_id: "R1", bank_tran_id: "B7" },
      });
      p.fetchImpl = gw.impl;
      const r = await p.refund({
        paymentId: "pay",
        amountPaisa: 25050,
        reason: "ফেরত Customer request",
        refundId: "11111111-2222",
        providerData: { bankTranId: "B7" },
      });
      expect(r).toEqual({ status: "PENDING", providerRefundId: "R1" });
      const q = new URL(gw.calls[0].url).searchParams;
      expect(q.get("bank_tran_id")).toBe("B7");
      expect(q.get("refund_amount")).toBe("250.50");
      expect(q.get("refund_remarks")).toBe("Customer request");
      expect(q.get("refe_id")).toBe("111111112222");
      expect(await p.refundStatus("R1")).toEqual({ status: "SUCCEEDED", providerRefundId: "R1" });
    });

    it("refund without a validated bank_tran_id fails without calling the gateway", async () => {
      const gw = fakeGateway({});
      p.fetchImpl = gw.impl;
      expect((await p.refund({ paymentId: "pay", amountPaisa: 100 })).status).toBe("FAILED");
      expect(gw.calls).toHaveLength(0);
    });

    it("refund rejected by the gateway is FAILED with the reason", async () => {
      p.fetchImpl = fakeGateway({
        "/merchantTransIDvalidationAPI.php": () => ({ APIConnect: "DONE", status: "failed", errorReason: "Already refunded" }),
      }).impl;
      expect(await p.refund({ paymentId: "p", amountPaisa: 100, providerData: { bankTranId: "B" } })).toMatchObject({
        status: "FAILED",
        error: "Already refunded",
      });
    });
  });

  describe("helpers", () => {
    it("tran_id is order number + attempt, max 30 chars", () => {
      expect(tranIdFor("KB-261223-7QK2M9", 1)).toBe("KB-261223-7QK2M9-A1");
      expect(tranIdFor("X".repeat(40)).length).toBe(30);
    });
    it("parses form and JSON bodies; keeps only safe fields", () => {
      expect(parseBody("a=1&b=x%20y")).toEqual({ a: "1", b: "x y" });
      expect(parseBody('{"a":1}')).toEqual({ a: 1 });
      expect(() => parseBody("{bad")).toThrow(WebhookVerificationError);
      expect(pickSafe({ tran_id: "T", store_passwd: "secret", card_no: "4111", status: "VALID" })).toEqual({
        tran_id: "T",
        status: "VALID",
      });
    });
    it("verify_sign: null when absent", () => {
      expect(checkVerifySign({ status: "VALID" }, STORE_PASS)).toBeNull();
    });

    /**
     * Fixed vector built by hand with the official PHP library's rules (SSLCOMMERZ_hash_verify): only listed keys that
     * are PRESENT in the POST (isset) are signed, ksort, `k=v` joined by `&`, store_passwd = md5(password).
     * Real sandbox IPNs list value_c/value_d in verify_key even when the merchant never sent them; signing them as
     * `value_c=` caused every real IPN to fail with "verify_sign mismatch" (A11 defect, 2026-12-23).
     */
    const PHP_VECTOR_SIGN = "1004e1483c594f2b404b6bff53fe2c7e";
    const vectorBody =
      "status=VALID&tran_date=2026-12-23+15%3A10%3A44&tran_id=KB-261223-AB12CD-A1&val_id=261223151044abc&amount=1250.00" +
      "&store_amount=1218.75&bank_tran_id=2612231510&store_id=teststore&value_a=pay-1&value_b=&risk_level=0" +
      "&verify_key=amount%2Cbank_tran_id%2Crisk_level%2Cstatus%2Cstore_id%2Ctran_date%2Ctran_id%2Cval_id%2Cvalue_a%2Cvalue_b%2Cvalue_c%2Cvalue_d" +
      `&verify_sign=${PHP_VECTOR_SIGN}`;

    it("verify_sign: matches the PHP-library vector (absent listed keys skipped, present empty kept, '+' decoded)", () => {
      expect(checkVerifySign(parseBody(vectorBody), STORE_PASS)).toBe(true);
      expect(checkVerifySign(parseBody(vectorBody.replace(PHP_VECTOR_SIGN, PHP_VECTOR_SIGN.toUpperCase())), STORE_PASS)).toBe(true);
      // A signed value changed -> mismatch; unsigned field (store_amount) changed -> still valid (not covered by the sign).
      expect(checkVerifySign(parseBody(vectorBody.replace("amount=1250.00", "amount=1.00")), STORE_PASS)).toBe(false);
      expect(checkVerifySign(parseBody(vectorBody.replace("store_amount=1218.75", "store_amount=1")), STORE_PASS)).toBe(true);
      // Present-but-empty value_b is signed: dropping it breaks the signature.
      expect(checkVerifySign(parseBody(vectorBody.replace("&value_b=", "")), STORE_PASS)).toBe(false);
      expect(checkVerifySign(parseBody(vectorBody), "wrong-password")).toBe(false);
    });

    const sha256 = (x: string) => createHash("sha256").update(x).digest("hex");
    const joinSorted = (d: Record<string, string>) =>
      Object.keys(d)
        .sort()
        .map((k) => `${k}=${d[k]}`)
        .join("&");
    const base = { status: "VALID", tran_id: "KB-1-A1", val_id: "V1", amount: "10.00" };
    const listed = "amount,status,tran_date,tran_id,val_id"; // tran_date listed but absent (seen on real sandbox IPNs)

    /**
     * SYNTHETIC IPN signed the way the real sandbox signs (confirmed by offline replay of a real IPN, 2026-12-23):
     * tran_date is listed in verify_key and signed, but absent from the body we receive.
     * verify_sign = md5(sorted k=v & store_passwd=md5(pw)); verify_sign_sha2 = sha256(same, store_passwd=sha256(pw)).
     */
    const TRAN_DATE = "2026-01-02 03:04:05";
    const synthetic = () => {
      const signed = { ...base, tran_date: TRAN_DATE };
      return {
        ...base,
        verify_key: listed,
        verify_sign: md5(joinSorted({ ...signed, store_passwd: md5(STORE_PASS) })),
        verify_sign_sha2: sha256(joinSorted({ ...signed, store_passwd: sha256(STORE_PASS) })),
      };
    };

    it("matchVerifySign: real sandbox scheme; a signed key missing from the body must be supplied by a trusted fill", () => {
      const f = synthetic();
      expect(matchVerifySign(f, STORE_PASS)).toBe(false);
      expect(matchVerifySign(f, STORE_PASS, { tran_date: TRAN_DATE })).toBe("sha256+filled:tran_date");
      expect(matchVerifySign({ ...f, verify_sign_sha2: undefined }, STORE_PASS, { tran_date: TRAN_DATE })).toBe("md5+filled:tran_date");
      expect(matchVerifySign({ ...f, verify_sign_sha2: "0".repeat(64) }, STORE_PASS, { tran_date: TRAN_DATE })).toBe(
        "md5+filled:tran_date",
      );
      expect(matchVerifySign(f, STORE_PASS, { tran_date: "2000-01-01 00:00:00" })).toBe(false);
      expect(matchVerifySign(f, "wrong", { tran_date: TRAN_DATE })).toBe(false);
      expect(matchVerifySign({ ...f, amount: "1.00" }, STORE_PASS, { tran_date: TRAN_DATE })).toBe(false);
      // A body value always wins over the fill (the fill cannot replace a signed value that was sent).
      expect(matchVerifySign({ ...f, tran_date: "2000-01-01 00:00:00" }, STORE_PASS, { tran_date: TRAN_DATE })).toBe(false);
      // Unconfirmed variants are NOT accepted: missing key signed as empty, sha256 with md5(password).
      const emptyVariant = md5(joinSorted({ ...base, tran_date: "", store_passwd: md5(STORE_PASS) }));
      expect(matchVerifySign({ ...base, verify_key: listed, verify_sign: emptyVariant }, STORE_PASS)).toBe(false);
      const sha2Md5Pw = sha256(joinSorted({ ...base, tran_date: TRAN_DATE, store_passwd: md5(STORE_PASS) }));
      expect(matchVerifySign({ ...base, verify_key: listed, verify_sign_sha2: sha2Md5Pw }, STORE_PASS, { tran_date: TRAN_DATE })).toBe(
        false,
      );
    });

    it("verifyWebhook: IPN without tran_date verifies using tran_date from the validation API, with one validation call", async () => {
      const gw = fakeGateway({
        "/validationserverAPI.php": (url: URL) => ({
          status: "VALID",
          tran_id: "KB-1-A1",
          val_id: url.searchParams.get("val_id"),
          amount: "10.00",
          currency_type: "BDT",
          currency_amount: "10.00",
          bank_tran_id: "BANK1",
          risk_level: "0",
          tran_date: TRAN_DATE,
        }),
      });
      p.fetchImpl = gw.impl;
      const ev = await p.verifyWebhook({ headers: {}, rawBody: new URLSearchParams(synthetic()).toString() });
      expect(ev).toMatchObject({ eventId: "val:V1", providerRef: "KB-1-A1", status: "PAID", amountPaisa: 1000 });
      expect((ev.payload as { signScheme: string }).signScheme).toBe("sha256+filled:tran_date");
      expect(gw.calls).toHaveLength(1);

      // The validation answer for this val_id carries another tran_date: still a mismatch.
      const gw2 = fakeGateway({
        "/validationserverAPI.php": () => ({ status: "VALID", tran_id: "KB-1-A1", val_id: "V1", tran_date: "2000-01-01 00:00:00" }),
      });
      p.fetchImpl = gw2.impl;
      await expect(p.verifyWebhook({ headers: {}, rawBody: new URLSearchParams(synthetic()).toString() })).rejects.toBeInstanceOf(
        WebhookVerificationError,
      );
    });

    /** Validation answer without the missing listed keys (value_c, value_d): the fill cannot help, mismatch stays. */
    const noFill = { "/validationserverAPI.php": () => ({ status: "VALID", tran_id: "KB-261223-AB12CD-A1", val_id: "261223151044abc" }) };

    it("rejected IPN carries our tran_id and, in SANDBOX mode only, the raw body (never in live mode)", async () => {
      p.fetchImpl = fakeGateway(noFill).impl;
      const raw = vectorBody.replace(PHP_VECTOR_SIGN, "0".repeat(32));
      const e1 = (await p.verifyWebhook({ headers: {}, rawBody: raw }).catch((e: unknown) => e)) as WebhookVerificationError;
      expect(e1.context.providerRef).toBe("KB-261223-AB12CD-A1");
      expect(e1.context.diagnosticBody).toBe(raw);
      expect(e1.context.diagnosticBody).not.toContain(STORE_PASS);
      process.env.SSLCOMMERZ_SANDBOX = "false";
      process.env.SSLCOMMERZ_ALLOW_LIVE = "true";
      const live = new SslcommerzPaymentProvider();
      live.fetchImpl = fakeGateway(noFill).impl;
      const e2 = (await live.verifyWebhook({ headers: {}, rawBody: raw }).catch((e: unknown) => e)) as WebhookVerificationError;
      expect(e2).toBeInstanceOf(WebhookVerificationError);
      expect(e2.context.diagnosticBody).toBeUndefined();
      expect(e2.context.providerRef).toBe("KB-261223-AB12CD-A1");
    });

    it("verify_sign mismatch: error lists key names only (verify_key, missing, unsigned), never values or the password", async () => {
      const gw = fakeGateway(noFill);
      p.fetchImpl = gw.impl;
      const raw = vectorBody.replace(PHP_VECTOR_SIGN, "0".repeat(32));
      const err = (await p.verifyWebhook({ headers: {}, rawBody: raw }).catch((e: unknown) => e)) as Error;
      expect(err).toBeInstanceOf(WebhookVerificationError);
      expect(err.message).toContain("verify_sign mismatch");
      expect(err.message).toContain("missing=[value_c,value_d]");
      expect(err.message).toContain("unsigned=[store_amount]");
      expect(err.message).toContain("verify_key=[amount,bank_tran_id,");
      for (const secret of ["1250.00", "261223151044abc", "pay-1", STORE_PASS, "2612231510"]) expect(err.message).not.toContain(secret);
      // One validation call (to fetch listed-but-missing signed keys), then still a mismatch.
      expect(gw.calls).toHaveLength(1);
    });
  });
});
