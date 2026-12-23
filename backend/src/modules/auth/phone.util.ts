import { Transform } from "class-transformer";

/** Bangladeshi mobile numbers: 11 digits starting 013-019 (same as src/lib/checkout.ts). */
export const BD_PHONE = /^01[3-9]\d{8}$/;

/** Accepts Bengali digits, spaces/hyphens/brackets/dots and the +880/880 prefix; returns 01XXXXXXXXX. */
export function normalizePhone(raw: string): string {
  const digits = "০১২৩৪৫৬৭৮৯";
  const s = raw
    .trim()
    .replace(/[০-৯]/g, (d) => String(digits.indexOf(d)))
    .replace(/[\s\-().]/g, "");
  if (s.startsWith("+880")) return "0" + s.slice(4);
  if (s.startsWith("880")) return "0" + s.slice(3);
  return s;
}

/** class-transformer helper: normalise phone strings before validation. */
export const NormalizePhone = () => Transform(({ value }) => (typeof value === "string" ? normalizePhone(value) : value));
/** Trim strings. */
export const Trim = () => Transform(({ value }) => (typeof value === "string" ? value.trim() : value));
/** Trim + lowercase (emails). */
export const LowerTrim = () => Transform(({ value }) => (typeof value === "string" ? value.trim().toLowerCase() : value));

/** Masks a phone for logs/admin lists: 017XXXXX678 -> 017*****678. */
export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  return phone.length >= 6 ? `${phone.slice(0, 3)}${"*".repeat(phone.length - 6)}${phone.slice(-3)}` : "***";
}
