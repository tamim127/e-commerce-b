import { toBengaliDigits } from "@/lib/format";

/** Taka with up to 2 decimals and Bengali digits: 1299.5 -> "৳১,২৯৯.৫০". */
export function taka(amount: number | null | undefined): string {
  const n = typeof amount === "number" && Number.isFinite(amount) ? amount : 0;
  const hasPaisa = Math.round(n * 100) % 100 !== 0;
  const text = new Intl.NumberFormat("en-IN", { minimumFractionDigits: hasPaisa ? 2 : 0, maximumFractionDigits: 2 }).format(n);
  return toBengaliDigits(`৳${text}`);
}

export function count(n: number | null | undefined): string {
  return toBengaliDigits(new Intl.NumberFormat("en-IN").format(typeof n === "number" ? n : 0));
}

/** "২৩ ডিসে, ২০২৬, ১০:৩০" in Asia/Dhaka. Empty input -> "—". */
export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("bn-BD", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function dateOnly(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("bn-BD", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", year: "numeric" });
}

/** ISO instant -> value for <input type="datetime-local"> in Asia/Dhaka. */
export function toDhakaLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() + 6 * 3600_000).toISOString().slice(0, 16);
}

/** <input type="datetime-local"> value interpreted in Asia/Dhaka -> ISO instant (or null when empty). */
export function fromDhakaLocalInput(value: string): string | null {
  if (!value) return null;
  const t = Date.parse(`${value}:00.000Z`);
  return Number.isNaN(t) ? null : new Date(t - 6 * 3600_000).toISOString();
}

type Tone = "neutral" | "success" | "warning" | "danger" | "info";

export const ORDER_STATUS: Record<string, { label: string; tone: Tone }> = {
  PENDING_PAYMENT: { label: "পেমেন্টের অপেক্ষায়", tone: "warning" },
  CONFIRMED: { label: "নিশ্চিত", tone: "info" },
  PROCESSING: { label: "প্রস্তুত হচ্ছে", tone: "info" },
  SHIPPED: { label: "পাঠানো হয়েছে", tone: "info" },
  DELIVERED: { label: "ডেলিভারি সম্পন্ন", tone: "success" },
  CANCELLED: { label: "বাতিল", tone: "danger" },
  RETURNED: { label: "ফেরত", tone: "neutral" },
};

export const PAYMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: "অপেক্ষমাণ", tone: "warning" },
  AUTHORIZED: { label: "অনুমোদিত", tone: "info" },
  PAID: { label: "পরিশোধিত", tone: "success" },
  FAILED: { label: "ব্যর্থ", tone: "danger" },
  CANCELLED: { label: "বাতিল", tone: "neutral" },
  PARTIALLY_REFUNDED: { label: "আংশিক ফেরত", tone: "warning" },
  REFUNDED: { label: "ফেরত দেওয়া হয়েছে", tone: "neutral" },
};

export const PAYMENT_PROVIDER: Record<string, string> = {
  COD: "ক্যাশ অন ডেলিভারি",
  SANDBOX: "স্যান্ডবক্স (পরীক্ষা)",
  STRIPE: "Stripe",
  SSLCOMMERZ: "SSLCommerz",
  BKASH: "বিকাশ (সেন্ড মানি)",
  NAGAD: "নগদ (সেন্ড মানি)",
  ROCKET: "রকেট (সেন্ড মানি)",
};

export const PRODUCT_STATUS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: "খসড়া", tone: "neutral" },
  ACTIVE: { label: "প্রকাশিত", tone: "success" },
  ARCHIVED: { label: "আর্কাইভ", tone: "warning" },
};

export const USER_STATUS: Record<string, { label: string; tone: Tone }> = {
  ACTIVE: { label: "সক্রিয়", tone: "success" },
  SUSPENDED: { label: "স্থগিত", tone: "warning" },
  DISABLED: { label: "নিষ্ক্রিয়", tone: "danger" },
};

export const CONTACT_STATUS: Record<string, { label: string; tone: Tone }> = {
  NEW: { label: "নতুন", tone: "info" },
  IN_PROGRESS: { label: "চলমান", tone: "warning" },
  RESOLVED: { label: "সমাধান হয়েছে", tone: "success" },
  SPAM: { label: "স্প্যাম", tone: "neutral" },
};

export const NEWSLETTER_STATUS: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: "নিশ্চিতকরণের অপেক্ষায়", tone: "warning" },
  CONFIRMED: { label: "নিশ্চিত", tone: "success" },
  UNSUBSCRIBED: { label: "আনসাবস্ক্রাইব", tone: "neutral" },
};

export const REVIEW_STATUS: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: "অপেক্ষমাণ", tone: "warning" },
  APPROVED: { label: "অনুমোদিত", tone: "success" },
  REJECTED: { label: "প্রত্যাখ্যাত", tone: "danger" },
};

export const PAGE_STATUS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: "খসড়া", tone: "neutral" },
  PUBLISHED: { label: "প্রকাশিত", tone: "success" },
};

export const INVENTORY_REASON: Record<string, string> = {
  INITIAL: "প্রারম্ভিক",
  ORDER: "অর্ডার",
  ORDER_CANCELLED: "অর্ডার বাতিল",
  RESTOCK: "রিস্টক",
  ADJUSTMENT: "সমন্বয়",
  RETURN: "ফেরত",
  DAMAGE: "ক্ষতিগ্রস্ত",
};

export function statusOf(map: Record<string, { label: string; tone: Tone }>, key: string | null | undefined): { label: string; tone: Tone } {
  if (!key) return { label: "—", tone: "neutral" };
  return map[key] ?? { label: key, tone: "neutral" };
}
