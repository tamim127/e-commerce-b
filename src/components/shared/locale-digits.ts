import { formatCount, toBengaliDigits } from "@/lib/format";
import type { Locale } from "@/stores/locale-store";

/** Digits for display: Bengali digits in Bangla, Western digits in English. */
export function localDigits(value: string | number, locale: Locale): string {
  return locale === "en" ? String(value) : toBengaliDigits(value);
}

/** Grouped count: "১,২০০" in Bangla, "1,200" in English. */
export function localCount(value: number, locale: Locale): string {
  return locale === "en" ? new Intl.NumberFormat("en-IN").format(value) : formatCount(value);
}
