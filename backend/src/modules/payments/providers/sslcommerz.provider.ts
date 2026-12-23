import { Injectable, Logger } from "@nestjs/common";
import { createHash, timingSafeEqual } from "node:crypto";
import { toPaisa } from "../../checkout/domain/totals";
import type { PaymentStatusValue } from "../domain/payment-state-machine";
import {
  ProviderUnavailableError,
  WebhookVerificationError,
  type FetchStatusOptions,
  type FetchStatusResult,
  type InitiateInput,
  type InitiateResult,
  type PaymentProvider,
  type ProviderAvailability,
  type ProviderMeta,
  type RefundInput,
  type RefundResult,
  type VerifiedWebhookEvent,
  type WebhookRequest,
} from "./payment-provider";

/**
 * SSLCommerz (Integration v4). Endpoints per the official SSLCommerz Node library (sslcommerz/SSLCommerz-NodeJS):
 * - init:        POST {host}/gwprocess/v4/api.php
 * - validation:  GET  {host}/validator/api/validationserverAPI.php?val_id&store_id&store_passwd&v=1&format=json
 * - query/refund GET  {host}/validator/api/merchantTransIDvalidationAPI.php (tran_id | bank_tran_id+refund_amount+refund_remarks+refe_id | refund_ref_id)
 *
 * Rules: a payment is confirmed ONLY by the server-side validation API (status VALID/VALIDATED, matching
 * tran_id, BDT currency and amount). The IPN and the browser return are only triggers. `store_passwd` is
 * never logged or stored (requests carrying it are never included in errors).
 */
export const SSLCZ_SANDBOX_HOST = "https://sandbox.sslcommerz.com";
export const SSLCZ_LIVE_HOST = "https://securepay.sslcommerz.com";
const TIMEOUT_MS = 20_000;

type Fetch = typeof fetch;
type Json = Record<string, unknown>;

interface Cfg {
  storeId: string;
  storePassword: string;
  host: string;
  sandbox: boolean;
  callbackBase: string;
}

/** IPN / validation fields we keep on PaymentEvent (no card data beyond what the gateway already masks). */
const KEEP_FIELDS = [
  "status",
  "tran_id",
  "val_id",
  "amount",
  "store_amount",
  "currency",
  "currency_type",
  "currency_amount",
  "bank_tran_id",
  "card_type",
  "card_brand",
  "card_issuer_country",
  "risk_level",
  "risk_title",
  "tran_date",
  "error",
] as const;

export function pickSafe(obj: Json): Json {
  const out: Json = {};
  for (const k of KEEP_FIELDS) if (obj[k] !== undefined && obj[k] !== null) out[k] = String(obj[k]).slice(0, 200);
  return out;
}

const md5 = (s: string) => createHash("md5").update(s, "utf8").digest("hex");

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

function safeHexEqual(expectedHex: string, givenHex: string): boolean {
  const e = Buffer.from(expectedHex, "utf8");
  const g = Buffer.from(givenHex.trim().toLowerCase(), "utf8");
  return e.length === g.length && timingSafeEqual(e, g);
}

function signString(fields: Json, keys: string[], passwd: string, fill: Json = {}): string {
  const data: Record<string, string> = {};
  for (const k of keys) {
    const has = (o: Json) => Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined && o[k] !== null;
    if (has(fields)) data[k] = String(fields[k]);
    else if (has(fill)) data[k] = String(fill[k]);
  }
  data.store_passwd = passwd;
  return Object.keys(data)
    .sort()
    .map((k) => `${k}=${data[k]}`)
    .join("&");
}

/**
 * IPN signature check. Returns the matching scheme, false on mismatch, null when unsigned.
 *
 * Scheme (official SSLCommerz PHP/Python libraries, and confirmed by replaying a real sandbox IPN offline, 2026-12-23):
 * the `verify_key` fields, ksorted, `k=v` joined with `&`, plus store_passwd:
 * - `verify_sign`      = md5(string with store_passwd = md5(password))
 * - `verify_sign_sha2` = sha256(string with store_passwd = sha256(password))
 * Real sandbox IPNs list `tran_date` in verify_key but the body that reaches us has no `tran_date`, so the
 * gateway signed a value we never received. `fill` supplies such listed-but-absent keys from a trusted source (the
 * validation API answer for the same tran_id/val_id); body values always win. Without it, the check fails.
 */
export function matchVerifySign(fields: Json, storePassword: string, fill: Json = {}): string | false | null {
  const sign = typeof fields.verify_sign === "string" ? fields.verify_sign : "";
  const sign2 = typeof fields.verify_sign_sha2 === "string" ? fields.verify_sign_sha2 : "";
  const keyList = typeof fields.verify_key === "string" ? fields.verify_key : "";
  if ((!sign && !sign2) || !keyList) return null;
  const keys = signedKeys(keyList);
  const filled = keys.filter((k) => !Object.prototype.hasOwnProperty.call(fields, k) && Object.prototype.hasOwnProperty.call(fill, k));
  const tag = filled.length ? `+filled:${filled.join(",")}` : "";
  if (sign2 && safeHexEqual(sha256(signString(fields, keys, sha256(storePassword), fill)), sign2)) return `sha256${tag}`;
  if (sign && safeHexEqual(md5(signString(fields, keys, md5(storePassword), fill)), sign)) return `md5${tag}`;
  return false;
}

/** true / false / null (unsigned); see matchVerifySign. */
export function checkVerifySign(fields: Json, storePassword: string): boolean | null {
  const m = matchVerifySign(fields, storePassword);
  return m === null ? null : m !== false;
}

function signedKeys(keyList: string): string[] {
  return keyList
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
}

/**
 * Safe diagnostics for a verify_sign mismatch: key NAMES only (the verify_key list, which listed keys are absent from
 * the body, and body keys not covered by the signature). Never values, never the password.
 */
export function verifySignDiagnostics(fields: Json): { verifyKey: string[]; missing: string[]; unsigned: string[] } {
  const verifyKey = signedKeys(typeof fields.verify_key === "string" ? fields.verify_key : "").map((k) => k.slice(0, 40));
  const missing = verifyKey.filter((k) => !Object.prototype.hasOwnProperty.call(fields, k));
  const unsigned = Object.keys(fields)
    .filter((k) => k !== "verify_sign" && k !== "verify_key" && !verifyKey.includes(k))
    .map((k) => k.slice(0, 40));
  return { verifyKey: verifyKey.slice(0, 60), missing: missing.slice(0, 60), unsigned: unsigned.slice(0, 60) };
}

/** application/x-www-form-urlencoded or JSON body -> flat object. */
export function parseBody(raw: string): Json {
  const t = raw.trim();
  if (t.startsWith("{")) {
    try {
      return JSON.parse(t) as Json;
    } catch {
      throw new WebhookVerificationError("malformed body");
    }
  }
  return Object.fromEntries(new URLSearchParams(t));
}

/** Our reference sent as tran_id: order number + attempt (unique per attempt, <= 30 chars). */
export function tranIdFor(orderNumber: string, attempt = 1): string {
  return `${orderNumber}-A${attempt}`.slice(0, 30);
}

export interface ValidationOutcome {
  status: PaymentStatusValue;
  amountPaisa?: number;
  meta: ProviderMeta;
  note?: string;
}

/**
 * Interprets a validation API response for the expected tran_id. VALID/VALIDATED with BDT is PAID,
 * unless risk_level=1 (held: AUTHORIZED, staff review) and `acceptRisk` is not set.
 * Anything that does not match (other tran_id, other currency) is not PAID.
 */
export function interpretValidation(v: Json, expectedTranId: string, opts: FetchStatusOptions = {}): ValidationOutcome {
  const status = String(v.status ?? "").toUpperCase();
  const meta: ProviderMeta = {
    valId: v.val_id ? String(v.val_id) : null,
    bankTranId: v.bank_tran_id ? String(v.bank_tran_id) : null,
    riskLevel: v.risk_level !== undefined ? Number(v.risk_level) : null,
    riskTitle: v.risk_title ? String(v.risk_title).slice(0, 100) : null,
    validationStatus: status || null,
  };
  if (status !== "VALID" && status !== "VALIDATED") {
    return { status: status === "INVALID_TRANSACTION" ? "FAILED" : "PENDING", meta, note: `VALIDATION_${status || "EMPTY"}` };
  }
  if (String(v.tran_id ?? "") !== expectedTranId) return { status: "PENDING", meta, note: "TRAN_ID_MISMATCH" };
  const currency = String(v.currency_type ?? v.currency ?? "").toUpperCase();
  if (currency !== "BDT") return { status: "PENDING", meta, note: `CURRENCY_${currency || "EMPTY"}` };
  let amountPaisa: number;
  try {
    amountPaisa = toPaisa(String(v.currency_amount ?? v.amount ?? ""));
  } catch {
    return { status: "PENDING", meta, note: "AMOUNT_UNPARSEABLE" };
  }
  if (Number(v.risk_level) === 1 && !opts.acceptRisk) return { status: "AUTHORIZED", amountPaisa, meta, note: "RISK_HOLD" };
  return { status: "PAID", amountPaisa, meta };
}

@Injectable()
export class SslcommerzPaymentProvider implements PaymentProvider {
  readonly code = "SSLCOMMERZ" as const;
  readonly displayName = "SSLCOMMERZ (কার্ড / মোবাইল ব্যাংকিং)";
  private readonly logger = new Logger(SslcommerzPaymentProvider.name);
  /** Replaceable in tests (mocked HTTP). */
  fetchImpl: Fetch = (...args) => globalThis.fetch(...args);

  private static readonly REQUIRED_ENV = [
    "SSLCOMMERZ_STORE_ID",
    "SSLCOMMERZ_STORE_PASSWORD",
    "SSLCOMMERZ_SANDBOX",
    "PAYMENT_CALLBACK_BASE_URL",
  ];

  private config(): { cfg: Cfg | null; reason?: string } {
    const env = process.env;
    const storeId = (env.SSLCOMMERZ_STORE_ID ?? "").trim();
    const storePassword = env.SSLCOMMERZ_STORE_PASSWORD ?? "";
    const callbackBase = (env.PAYMENT_CALLBACK_BASE_URL ?? "").trim().replace(/\/+$/, "");
    if (!storeId || !storePassword || !/^https?:\/\/[^\s]+$/.test(callbackBase)) return { cfg: null, reason: "NOT_CONFIGURED" };
    const sandbox = (env.SSLCOMMERZ_SANDBOX ?? "true").toLowerCase() !== "false";
    // Live is disabled in this build unless explicitly allowed (D12): no real payments.
    if (!sandbox && (env.SSLCOMMERZ_ALLOW_LIVE ?? "").toLowerCase() !== "true") return { cfg: null, reason: "LIVE_NOT_ALLOWED" };
    return { cfg: { storeId, storePassword, sandbox, host: sandbox ? SSLCZ_SANDBOX_HOST : SSLCZ_LIVE_HOST, callbackBase } };
  }

  availability(): ProviderAvailability {
    const { cfg, reason } = this.config();
    return cfg
      ? { enabled: true, requiredEnv: [...SslcommerzPaymentProvider.REQUIRED_ENV] }
      : { enabled: false, reason, requiredEnv: [...SslcommerzPaymentProvider.REQUIRED_ENV] };
  }

  get isSandbox(): boolean {
    return this.config().cfg?.sandbox ?? true;
  }

  private cfg(): Cfg {
    const { cfg, reason } = this.config();
    if (!cfg) throw new ProviderUnavailableError(this.code, reason ?? "NOT_CONFIGURED");
    return cfg;
  }

  /** HTTP call that never leaks credentials: errors carry only the endpoint name and status. */
  private async call(endpoint: string, url: string, init?: RequestInit): Promise<Json> {
    let res: Response;
    try {
      res = await this.fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (err) {
      const name = err instanceof Error ? err.name : "Error";
      throw new Error(`SSLCommerz ${endpoint} request failed (${name})`);
    }
    const text = await res.text();
    if (!res.ok) throw new Error(`SSLCommerz ${endpoint} HTTP ${res.status}`);
    try {
      return JSON.parse(text) as Json;
    } catch {
      throw new Error(`SSLCommerz ${endpoint} returned non-JSON`);
    }
  }

  private query(cfg: Cfg, path: string, params: Record<string, string>): string {
    const q = new URLSearchParams({ ...params, store_id: cfg.storeId, store_passwd: cfg.storePassword, v: "1", format: "json" });
    return `${cfg.host}${path}?${q.toString()}`;
  }

  async initiate(input: InitiateInput): Promise<InitiateResult> {
    const cfg = this.cfg();
    const tranId = tranIdFor(input.orderNumber, input.attempt ?? 1);
    const amount = (input.amountPaisa / 100).toFixed(2);
    const a = input.address;
    const cb = `${cfg.callbackBase}/api/v1/payments`;
    const form = new URLSearchParams({
      store_id: cfg.storeId,
      store_passwd: cfg.storePassword,
      total_amount: amount,
      currency: "BDT",
      tran_id: tranId,
      success_url: `${cb}/sslcommerz/return/success`,
      fail_url: `${cb}/sslcommerz/return/fail`,
      cancel_url: `${cb}/sslcommerz/return/cancel`,
      ipn_url: `${cb}/webhooks/sslcommerz`,
      shipping_method: "Courier",
      num_of_item: String(Math.max(1, input.itemCount ?? 1)),
      product_name: `KroyBela order ${input.orderNumber}`.slice(0, 255),
      product_category: "general",
      product_profile: "physical-goods",
      cus_name: input.customer.name.slice(0, 50),
      cus_email: (input.customer.email ?? "").slice(0, 50),
      cus_phone: input.customer.phone,
      cus_add1: (a?.addressLine ?? "N/A").slice(0, 50),
      cus_city: (a?.district ?? "N/A").slice(0, 50),
      cus_state: (a?.division ?? "").slice(0, 50),
      cus_postcode: a?.postalCode ?? "0000",
      cus_country: "Bangladesh",
      ship_name: (a?.fullName ?? input.customer.name).slice(0, 50),
      ship_add1: (a?.addressLine ?? "N/A").slice(0, 50),
      ship_city: (a?.district ?? "N/A").slice(0, 50),
      ship_state: (a?.division ?? "").slice(0, 50),
      ship_postcode: a?.postalCode ?? "0000",
      ship_country: "Bangladesh",
      value_a: input.paymentId,
      value_b: input.orderNumber,
    });
    const res = await this.call("init", `${cfg.host}/gwprocess/v4/api.php`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    const url = typeof res.GatewayPageURL === "string" ? res.GatewayPageURL : "";
    if (String(res.status).toUpperCase() !== "SUCCESS" || !/^https:\/\//.test(url)) {
      const reason = typeof res.failedreason === "string" ? res.failedreason.slice(0, 200) : "unknown";
      this.logger.warn({ tranId, reason }, "SSLCommerz session init failed");
      throw new Error(`SSLCommerz session init failed: ${reason}`);
    }
    return { status: "PENDING", providerRef: tranId, redirectUrl: url };
  }

  /** Server-side validation of a val_id (the ONLY way an SSLCommerz payment becomes PAID). */
  async validate(valId: string, expectedTranId: string, opts?: FetchStatusOptions): Promise<ValidationOutcome & { raw: Json }> {
    const cfg = this.cfg();
    const raw = await this.call("validation", this.query(cfg, "/validator/api/validationserverAPI.php", { val_id: valId }));
    return { ...interpretValidation(raw, expectedTranId, opts), raw: pickSafe(raw) };
  }

  /**
   * IPN: parse, check verify_sign when present (reject mismatch), then confirm with the validation API
   * (successful IPN) or the transaction query (failed/cancelled IPN). The IPN body itself is never trusted.
   */
  async verifyWebhook(req: WebhookRequest): Promise<VerifiedWebhookEvent> {
    const cfg = this.cfg();
    const fields = parseBody(req.rawBody);
    const tranId = typeof fields.tran_id === "string" ? fields.tran_id : "";
    if (!tranId) throw new WebhookVerificationError("missing tran_id");
    const ipnStatus = String(fields.status ?? "").toUpperCase();
    const valId = typeof fields.val_id === "string" ? fields.val_id : "";
    const isValid = !!valId && (ipnStatus === "VALID" || ipnStatus === "VALIDATED");
    let scheme = matchVerifySign(fields, cfg.storePassword);
    let validation: (ValidationOutcome & { raw: Json }) | undefined;
    if (scheme === false && isValid && verifySignDiagnostics(fields).missing.length > 0) {
      // The gateway signs fields (tran_date) that do not reach us in the IPN body. Take them from the validation API
      // for this val_id + OUR tran_id (the call we make anyway to confirm), then check the signature again.
      validation = await this.validate(valId, tranId);
      scheme = matchVerifySign(fields, cfg.storePassword, validation.raw);
    }
    if (scheme === false) {
      // Key names only in the message (stored as PaymentEvent.processingError and logged): no values, no password.
      const d = verifySignDiagnostics(fields);
      throw new WebhookVerificationError(
        `verify_sign mismatch; verify_key=[${d.verifyKey.join(",")}]; missing=[${d.missing.join(",")}]; unsigned=[${d.unsigned.join(",")}]`,
        {
          providerRef: /^[A-Za-z0-9-]{4,30}$/.test(tranId) ? tranId : undefined,
          // SANDBOX ONLY: raw body for offline replay against candidate schemes. An IPN body carries no credential
          // (store_passwd is never sent by SSLCommerz). Never captured when the live host is configured.
          diagnosticBody: cfg.sandbox ? req.rawBody.slice(0, 16_384) : undefined,
        },
      );
    }
    let fetched: FetchStatusResult;
    if (isValid) {
      const v = validation ?? (await this.validate(valId, tranId));
      fetched = {
        status: v.status,
        amountPaisa: v.amountPaisa,
        raw: v.raw,
        meta: { ...v.meta, note: v.note ?? null },
        eventId: `val:${valId}`,
      };
    } else {
      fetched = await this.fetchByTranId(tranId);
    }
    return {
      eventId: fetched.eventId ?? `ipn:${tranId}:${ipnStatus || "UNKNOWN"}`,
      type: `ipn.${ipnStatus.toLowerCase() || "unknown"}`,
      providerRef: tranId,
      paymentId: typeof fields.value_a === "string" ? fields.value_a : undefined,
      status: fetched.status,
      amountPaisa: fetched.amountPaisa,
      payload: { ipn: pickSafe(fields), confirmedBy: fetched.raw, signScheme: scheme },
      meta: fetched.meta,
    };
  }

  /** Transaction query by tran_id; a VALID/VALIDATED element is re-confirmed through the validation API. */
  private async fetchByTranId(tranId: string, opts?: FetchStatusOptions): Promise<FetchStatusResult> {
    const cfg = this.cfg();
    const res = await this.call(
      "transaction-query",
      this.query(cfg, "/validator/api/merchantTransIDvalidationAPI.php", { tran_id: tranId }),
    );
    const elements = Array.isArray(res.element) ? (res.element as Json[]) : [];
    const valid = elements.find((e) => ["VALID", "VALIDATED"].includes(String(e.status ?? "").toUpperCase()) && e.val_id);
    if (valid) {
      const v = await this.validate(String(valid.val_id), tranId, opts);
      return {
        status: v.status,
        amountPaisa: v.amountPaisa,
        raw: v.raw,
        meta: { ...v.meta, note: v.note ?? null },
        eventId: `val:${String(valid.val_id)}`,
      };
    }
    const statuses = elements.map((e) => String(e.status ?? "").toUpperCase());
    const failed = statuses.some((s) => ["FAILED", "CANCELLED", "EXPIRED"].includes(s));
    return {
      status: failed ? "FAILED" : "PENDING",
      raw: { APIConnect: res.APIConnect ?? null, found: elements.length, statuses },
      meta: { lastQueryStatuses: statuses.join(",") || null },
      ...(failed ? { eventId: `query:${tranId}:${statuses.join(",")}` } : {}),
    };
  }

  async fetchStatus(_paymentId: string, providerRef?: string | null, options?: FetchStatusOptions): Promise<FetchStatusResult> {
    if (!providerRef) return { status: "PENDING", raw: { note: "no tran_id yet" } };
    return this.fetchByTranId(providerRef, options);
  }

  /** Refund initiation. SSLCommerz processes refunds asynchronously: "success" means accepted (PENDING). */
  async refund(input: RefundInput): Promise<RefundResult> {
    const cfg = this.cfg();
    const data = (input.providerData && typeof input.providerData === "object" ? input.providerData : {}) as Json;
    const bankTranId = typeof data.bankTranId === "string" ? data.bankTranId : "";
    if (!bankTranId) return { status: "FAILED", error: "bank_tran_id unknown (payment not validated)" };
    const res = await this.call(
      "refund",
      this.query(cfg, "/validator/api/merchantTransIDvalidationAPI.php", {
        bank_tran_id: bankTranId,
        refund_amount: (input.amountPaisa / 100).toFixed(2),
        refund_remarks:
          (input.reason ?? "Refund")
            .replace(/[^\x20-\x7E]/g, "")
            .trim()
            .slice(0, 200) || "Refund",
        refe_id: (input.refundId ?? input.paymentId).replace(/-/g, "").slice(0, 32),
      }),
    );
    const api = String(res.APIConnect ?? "").toUpperCase();
    const st = String(res.status ?? "").toLowerCase();
    const refId = typeof res.refund_ref_id === "string" && res.refund_ref_id ? res.refund_ref_id : undefined;
    if (api === "DONE" && (st === "success" || st === "processing")) return { status: "PENDING", providerRefundId: refId };
    return { status: "FAILED", providerRefundId: refId, error: String(res.errorReason ?? res.status ?? api).slice(0, 200) };
  }

  async refundStatus(providerRefundId: string): Promise<RefundResult> {
    const cfg = this.cfg();
    const res = await this.call(
      "refund-query",
      this.query(cfg, "/validator/api/merchantTransIDvalidationAPI.php", { refund_ref_id: providerRefundId }),
    );
    const st = String(res.status ?? "").toLowerCase();
    if (st === "refunded") return { status: "SUCCEEDED", providerRefundId };
    if (st === "cancelled" || st === "failed")
      return { status: "FAILED", providerRefundId, error: String(res.errorReason ?? st).slice(0, 200) };
    return { status: "PENDING", providerRefundId };
  }
}
