/*
 * Store-wide sale (FLASH_SALE campaign) display logic. Pure and clock-free (callers pass `now`), so it is unit-tested and
 * safe in cached server components. Every number shown comes from the API's campaign and product data; nothing here
 * invents a discount, a deadline or a stock figure.
 */
import { flashSaleStatus, type FlashSaleStatus } from "@/lib/flash-sale";
import { toBengaliDigits } from "@/lib/format";
import type { Product } from "@/types";

/** Rounded percentage off the list price; 0 when there is no real discount. */
export function salePercent(price: number, listPrice: number | undefined): number {
  if (!listPrice || !Number.isFinite(listPrice) || !Number.isFinite(price) || listPrice <= price || price < 0) return 0;
  return Math.round(((listPrice - price) / listPrice) * 100);
}

export interface SaleSummary {
  /** Smallest and largest percentage off among the campaign's products (equal when the sale is uniform). */
  minPercent: number;
  maxPercent: number;
  /** Campaign products that really show a discount. */
  productCount: number;
  /** True only when every product of the published catalogue is in this campaign. */
  coversAll: boolean;
}

/**
 * Summarise a campaign from its products. `catalogue` is the full published catalogue (null when unknown); "all products"
 * is claimed only when every catalogue product carries this campaign's sale.
 */
export function summarizeSale(campaignId: string, products: readonly Product[], catalogue: readonly Product[] | null): SaleSummary | null {
  const percents = products
    .filter((p) => p.sale && (!campaignId || p.sale.campaignId === campaignId))
    .map((p) => salePercent(p.price, p.sale?.listPrice))
    .filter((pct) => pct > 0);
  if (percents.length === 0) return null;
  const coversAll =
    catalogue !== null && catalogue.length > 0 && catalogue.every((p) => p.sale && (!campaignId || p.sale.campaignId === campaignId));
  return { minPercent: Math.min(...percents), maxPercent: Math.max(...percents), productCount: percents.length, coversAll };
}

export interface SaleHeadline {
  /** "সব পণ্যে" / "বাছাই করা পণ্যে" */
  lead: string;
  /** "৩০%" (Bengali digits) */
  percent: string;
  /** "ছাড়" / "পর্যন্ত ছাড়" */
  tail: string;
  /** Whole sentence, e.g. "সব পণ্যে ৩০% ছাড়". */
  text: string;
}

/** Headline from real data: uniform sale -> "সব পণ্যে ৩০% ছাড়"; mixed percentages -> "... ৪০% পর্যন্ত ছাড়". */
export function saleHeadline(summary: SaleSummary): SaleHeadline {
  const lead = summary.coversAll ? "সব পণ্যে" : "বাছাই করা পণ্যে";
  const uniform = summary.minPercent === summary.maxPercent;
  const percent = `${toBengaliDigits(summary.maxPercent)}%`;
  const tail = uniform ? "ছাড়" : "পর্যন্ত ছাড়";
  return { lead, percent, tail, text: `${lead} ${percent} ${tail}` };
}

/** Running right now (with a clock that may be corrected by the server offset). */
export function isSaleLive(startsAt: string | undefined, endsAt: string, now: number): boolean {
  return saleStatus(startsAt, endsAt, now) === "active";
}

export function saleStatus(startsAt: string | undefined, endsAt: string, now: number): FlashSaleStatus {
  return flashSaleStatus(startsAt, endsAt, now);
}

/**
 * Clock offset (server minus browser) from one round trip: the server's time is taken to be read halfway between sending
 * and receiving. Returns 0 for unusable input.
 */
export function estimateClockOffset(sentAt: number, serverNow: number, receivedAt: number): number {
  if (![sentAt, serverNow, receivedAt].every(Number.isFinite) || receivedAt < sentAt) return 0;
  return Math.round(serverNow - (sentAt + receivedAt) / 2);
}

/** Milliseconds until `endsAt`, clamped for setTimeout (which overflows above ~24.8 days). */
export function msUntil(endsAt: string, now: number): number {
  const end = new Date(endsAt).getTime();
  if (Number.isNaN(end)) return 0;
  return Math.min(Math.max(0, end - now), 2_147_000_000);
}

const BN_MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"] as const;
const DHAKA_OFFSET_MS = 6 * 3600 * 1000; // Asia/Dhaka is UTC+06:00 all year.

function dayPeriod(hour: number): string {
  if (hour >= 4 && hour < 6) return "ভোর";
  if (hour >= 6 && hour < 12) return "সকাল";
  if (hour >= 12 && hour < 15) return "দুপুর";
  if (hour >= 15 && hour < 18) return "বিকেল";
  if (hour >= 18 && hour < 20) return "সন্ধ্যা";
  return "রাত";
}

/** "৩১ ডিসেম্বর, রাত ১১:৫৯" in Bangladesh time, independent of the server's and the browser's time zone. */
export function formatSaleEnd(endsAt: string): string {
  const t = new Date(endsAt).getTime();
  if (Number.isNaN(t)) return "";
  const d = new Date(t + DHAKA_OFFSET_MS);
  const hour = d.getUTCHours();
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const minute = String(d.getUTCMinutes()).padStart(2, "0");
  return toBengaliDigits(`${d.getUTCDate()} ${BN_MONTHS[d.getUTCMonth()]}, ${dayPeriod(hour)} ${h12}:${minute}`);
}

/** Up to `count` distinct product photos of the campaign for the banner (in-stock first). */
export function salePhotos(products: readonly Product[], count: number): Array<{ src: string; alt: string; slug: string }> {
  const sorted = [...products].sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0));
  const out: Array<{ src: string; alt: string; slug: string }> = [];
  const seen = new Set<string>();
  for (const p of sorted) {
    const src = p.images[0];
    if (!src || seen.has(src)) continue;
    seen.add(src);
    out.push({ src, alt: p.name, slug: p.slug });
    if (out.length >= count) break;
  }
  return out;
}
