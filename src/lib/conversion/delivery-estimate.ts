import type { DayRange, FeatureSettings } from "@/lib/api/features-a12";
import { toBengaliDigits } from "@/lib/format";

/** All 64 districts of Bangladesh by division (Features v2 #7 district picker). */
export const BD_DIVISIONS: ReadonlyArray<{ name: string; districts: readonly string[] }> = [
  { name: "ঢাকা", districts: ["ঢাকা", "গাজীপুর", "নারায়ণগঞ্জ", "নরসিংদী", "মানিকগঞ্জ", "মুন্সিগঞ্জ", "কিশোরগঞ্জ", "টাঙ্গাইল", "ফরিদপুর", "গোপালগঞ্জ", "মাদারীপুর", "রাজবাড়ী", "শরীয়তপুর"] },
  { name: "চট্টগ্রাম", districts: ["চট্টগ্রাম", "কক্সবাজার", "কুমিল্লা", "ফেনী", "নোয়াখালী", "লক্ষ্মীপুর", "চাঁদপুর", "ব্রাহ্মণবাড়িয়া", "রাঙ্গামাটি", "খাগড়াছড়ি", "বান্দরবান"] },
  { name: "রাজশাহী", districts: ["রাজশাহী", "নাটোর", "নওগাঁ", "চাঁপাইনবাবগঞ্জ", "পাবনা", "সিরাজগঞ্জ", "বগুড়া", "জয়পুরহাট"] },
  { name: "খুলনা", districts: ["খুলনা", "যশোর", "সাতক্ষীরা", "বাগেরহাট", "নড়াইল", "মাগুরা", "ঝিনাইদহ", "কুষ্টিয়া", "চুয়াডাঙ্গা", "মেহেরপুর"] },
  { name: "বরিশাল", districts: ["বরিশাল", "পটুয়াখালী", "ভোলা", "পিরোজপুর", "বরগুনা", "ঝালকাঠি"] },
  { name: "সিলেট", districts: ["সিলেট", "মৌলভীবাজার", "হবিগঞ্জ", "সুনামগঞ্জ"] },
  { name: "রংপুর", districts: ["রংপুর", "দিনাজপুর", "ঠাকুরগাঁও", "পঞ্চগড়", "নীলফামারী", "লালমনিরহাট", "কুড়িগ্রাম", "গাইবান্ধা"] },
  { name: "ময়মনসিংহ", districts: ["ময়মনসিংহ", "জামালপুর", "শেরপুর", "নেত্রকোনা"] },
];

export const ALL_DISTRICTS: readonly string[] = BD_DIVISIONS.flatMap((d) => d.districts);
export const DEFAULT_DISTRICT = "ঢাকা";
export const DISTRICT_STORAGE_KEY = "kroybela-delivery-district";

/** Couriers price "inside Dhaka" as Dhaka district; everything else is "outside Dhaka". */
export type DeliveryZone = "insideDhaka" | "outsideDhaka";
export const zoneOf = (district: string): DeliveryZone => (district === "ঢাকা" ? "insideDhaka" : "outsideDhaka");

export interface DeliveryEstimate {
  district: string;
  zone: DeliveryZone;
  range: DayRange;
  /** e.g. "১–২ দিন" or "২ দিন" */
  daysText: string;
  /** e.g. "২৫–২৭ ডিসেম্বর" (Asia/Dhaka), or "২৫ ডিসেম্বর" for a one-day range. */
  dateText: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const dayMonth = new Intl.DateTimeFormat("bn-BD", { day: "numeric", month: "long", timeZone: "Asia/Dhaka" });
const dayOnly = new Intl.DateTimeFormat("bn-BD", { day: "numeric", timeZone: "Asia/Dhaka" });
const monthOnly = new Intl.DateTimeFormat("en-US", { month: "numeric", timeZone: "Asia/Dhaka" });

function dateRangeText(from: Date, to: Date): string {
  if (from.getTime() === to.getTime()) return dayMonth.format(from);
  if (monthOnly.format(from) === monthOnly.format(to)) return `${dayOnly.format(from)}–${dayMonth.format(to)}`;
  return `${dayMonth.format(from)} – ${dayMonth.format(to)}`;
}

export function estimateDelivery(district: string, estimates: FeatureSettings["deliveryEstimates"], now: Date): DeliveryEstimate {
  const known = ALL_DISTRICTS.includes(district) ? district : DEFAULT_DISTRICT;
  const zone = zoneOf(known);
  const range = estimates[zone];
  const from = new Date(now.getTime() + range.minDays * DAY_MS);
  const to = new Date(now.getTime() + range.maxDays * DAY_MS);
  const daysText =
    range.minDays === range.maxDays ? `${toBengaliDigits(range.maxDays)} দিন` : `${toBengaliDigits(range.minDays)}–${toBengaliDigits(range.maxDays)} দিন`;
  return { district: known, zone, range, daysText, dateText: dateRangeText(from, to) };
}

export function readDistrict(storage: Pick<Storage, "getItem"> | null | undefined): string {
  try {
    const saved = storage?.getItem(DISTRICT_STORAGE_KEY);
    return saved && ALL_DISTRICTS.includes(saved) ? saved : DEFAULT_DISTRICT;
  } catch {
    return DEFAULT_DISTRICT;
  }
}

export function saveDistrict(storage: Pick<Storage, "setItem"> | null | undefined, district: string): void {
  try {
    if (ALL_DISTRICTS.includes(district)) storage?.setItem(DISTRICT_STORAGE_KEY, district);
  } catch {
    // storage blocked: the choice lasts for this page only
  }
}
