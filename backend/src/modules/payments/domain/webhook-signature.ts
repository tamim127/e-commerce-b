import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Stripe-style signature header: `t=<unix seconds>,v1=<hex hmac-sha256(secret, "<t>.<rawBody>")>`.
 * Used by the sandbox provider; real providers use their own schemes inside their adapters.
 */
export const SIGNATURE_TOLERANCE_SECONDS = 300;

export function signPayload(secret: string, rawBody: string, timestampSeconds: number): string {
  if (!secret) throw new Error("missing signing secret");
  const mac = createHmac("sha256", secret).update(`${timestampSeconds}.${rawBody}`, "utf8").digest("hex");
  return `t=${timestampSeconds},v1=${mac}`;
}

export type SignatureCheck = { ok: true } | { ok: false; reason: "MISSING" | "MALFORMED" | "STALE" | "MISMATCH" };

export function verifySignature(
  secret: string,
  rawBody: string,
  header: string | undefined,
  nowSeconds: number,
  toleranceSeconds = SIGNATURE_TOLERANCE_SECONDS,
): SignatureCheck {
  if (!header) return { ok: false, reason: "MISSING" };
  const parts = new Map<string, string>();
  for (const piece of header.split(",")) {
    const i = piece.indexOf("=");
    if (i > 0) parts.set(piece.slice(0, i).trim(), piece.slice(i + 1).trim());
  }
  const t = Number(parts.get("t"));
  const v1 = parts.get("v1");
  if (!Number.isInteger(t) || !v1 || !/^[0-9a-f]{64}$/.test(v1)) return { ok: false, reason: "MALFORMED" };
  if (Math.abs(nowSeconds - t) > toleranceSeconds) return { ok: false, reason: "STALE" };
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`, "utf8").digest();
  const given = Buffer.from(v1, "hex");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: "MISMATCH" };
  return { ok: true };
}

/** HMAC token binding a sandbox checkout page to one payment id (prevents completing other payments). */
export function sandboxPageToken(secret: string, paymentId: string): string {
  return createHmac("sha256", secret).update(`sandbox-page:${paymentId}`, "utf8").digest("base64url");
}

export function safeEqualString(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
