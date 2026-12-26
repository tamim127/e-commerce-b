import { formatDateBn, formatDayBn } from "@/lib/date";
import { formatCount, formatPrice } from "@/lib/format";
import { ORDER_STATUS_LABELS } from "@/lib/orders";
import type { Locale } from "@/stores/locale-store";
import type { OrderStatus } from "@/types";

const DHAKA = "Asia/Dhaka";

/** Plain count: Bengali digits for bn, Western digits for en. */
export function countText(value: number, locale: Locale): string {
  return locale === "en" ? new Intl.NumberFormat("en-US").format(value) : formatCount(value);
}

/** Taka amount: keeps the ৳ sign; Western digits for en. */
export function priceText(amount: number, locale: Locale): string {
  return locale === "en" ? `৳${new Intl.NumberFormat("en-US").format(Math.round(amount))}` : formatPrice(amount);
}

/** Date and time in Bangladesh time, e.g. "26 Dec 2026, 4:58 PM" (en) or the Bengali form (bn). */
export function dateText(iso: string, locale: Locale): string {
  if (locale !== "en") return formatDateBn(iso);
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: DHAKA, day: "numeric", month: "short", year: "numeric" }).format(date);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: DHAKA, hour: "numeric", minute: "2-digit", hour12: true }).format(date);
  return `${day}, ${time}`;
}

/** Long date only, e.g. "26 December 2026" (en) or the Bengali form (bn). */
export function dayText(iso: string, locale: Locale): string {
  if (locale !== "en") return formatDayBn(iso);
  return new Intl.DateTimeFormat("en-GB", { timeZone: DHAKA, day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
}

const ORDER_STATUS_EN: Record<OrderStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  processing: "Being prepared",
  shipped: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Returned",
};

/** Order status label in the active language. */
export function orderStatusText(status: OrderStatus, locale: Locale): string {
  return locale === "en" ? ORDER_STATUS_EN[status] : ORDER_STATUS_LABELS[status];
}

const DELIVERY_EN: Record<string, string> = {
  standard: "Standard delivery",
  express: "Express delivery",
  pickup: "Store pickup",
};

const PAYMENT_EN: Record<string, string> = {
  cod: "Cash on delivery",
  bkash: "bKash",
  nagad: "Nagad",
  rocket: "Rocket",
  sslcommerz: "SSLCommerz (card / mobile banking)",
  card: "Debit / credit card",
};

/** Payment or delivery method name; English names come from the value, Bengali keeps the stored label. */
export function methodText(kind: "payment" | "delivery", value: string, locale: Locale, bnLabel: string): string {
  const name = (kind === "payment" ? PAYMENT_EN : DELIVERY_EN)[value];
  // A raw code (no stored label yet, e.g. "rocket") reads better as the method's name in Bengali too.
  if (locale !== "en") return bnLabel === value && name ? name : bnLabel;
  return name ?? bnLabel;
}

const PAYMENT_STATUS_EN: Record<string, string> = {
  pending: "Pending",
  authorized: "Authorised",
  paid: "Paid",
  failed: "Failed",
  refunded: "Refunded",
  partially_refunded: "Partially refunded",
  cancelled: "Cancelled",
};

export function paymentStatusText(status: string, locale: Locale, bnLabel: string): string {
  return locale === "en" ? (PAYMENT_STATUS_EN[status] ?? bnLabel) : bnLabel;
}
