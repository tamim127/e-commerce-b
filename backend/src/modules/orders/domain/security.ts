import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** One-time guest access token (returned once, stored as SHA-256 hex). */
export function newAccessToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: sha256Hex(token) };
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ab.length === bb.length && ab.length > 0 && timingSafeEqual(ab, bb);
}

/** Stable JSON (sorted object keys, recursively) for request hashing. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

/** Hash of the request body used with the Idempotency-Key: same body (any key order) = same hash. */
export function requestHash(body: unknown): string {
  return sha256Hex(canonicalJson(body ?? {}));
}

/** "Rahim Uddin" -> "R**** U****"; works on Bengali text (code points, not UTF-16 units). */
export function maskName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => {
      const chars = Array.from(part);
      return chars[0] + "*".repeat(Math.max(chars.length - 1, 1));
    })
    .join(" ");
}

/** "01712345678" -> "017*****678". */
export function maskPhone(phone: string): string {
  if (phone.length < 7) return "*".repeat(phone.length);
  return phone.slice(0, 3) + "*".repeat(phone.length - 6) + phone.slice(-3);
}

/** Bangladeshi mobile: accepts Bengali digits, spaces, +880/880; returns 01XXXXXXXXX (unvalidated). */
export function normalizeBdPhone(raw: string): string {
  const digits = "০১২৩৪৫৬৭৮৯";
  const s = raw.replace(/[০-৯]/g, (d) => String(digits.indexOf(d))).replace(/[\s\-().]/g, "");
  if (s.startsWith("+880")) return "0" + s.slice(4);
  if (s.startsWith("880")) return "0" + s.slice(3);
  return s;
}

export const BD_PHONE = /^01[3-9]\d{8}$/;
