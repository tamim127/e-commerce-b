/**
 * Admin helpers for features v2 (engineering/FEATURES_V2.md, Agent 06 screens).
 * Mirrors backend response shapes:
 * - risk flags: backend/src/modules/orders/order-risk.ts (A05)
 * - invoice / label: backend/src/modules/orders/order-invoice.ts (A05)
 * - stock alerts: backend/src/modules/stock-alerts (A14)
 * - today's deal and abandoned carts: A14 (deals.service.ts, abandoned-carts.service.ts)
 */
import qrcode from "qrcode-generator";
import type { OrderAddress } from "./sales-types";

export const RISK_FLAG_CODES = ["REPEAT_PHONE_24H", "PRIOR_CANCELLED_OR_RETURNED", "HIGH_VALUE_NEW_CUSTOMER", "ADDRESS_INCOMPLETE"] as const;
export type RiskFlagCode = (typeof RISK_FLAG_CODES)[number];

export interface RiskFlag {
  code: RiskFlagCode | string;
  label: string;
}

/** Staff-facing Bengali labels. The server label is used when the code is unknown. */
export const RISK_FLAG_LABELS: Record<RiskFlagCode, string> = {
  REPEAT_PHONE_24H: "একই ফোন থেকে ২৪ ঘণ্টায় ৩টির বেশি অর্ডার",
  PRIOR_CANCELLED_OR_RETURNED: "আগে বাতিল বা ফেরত হওয়া অর্ডার আছে",
  HIGH_VALUE_NEW_CUSTOMER: "নতুন গ্রাহকের বড় অর্ডার",
  ADDRESS_INCOMPLETE: "ঠিকানা অসম্পূর্ণ",
};

/** Risk flags shown to staff; an empty list means nothing to show. */
export function riskFlagsOf(input: { riskFlags?: RiskFlag[] | null } | null | undefined): RiskFlag[] {
  if (!input?.riskFlags || !Array.isArray(input.riskFlags)) return [];
  // The server label carries the count (e.g. "৪টি অর্ডার"); fall back to the local label when it is missing.
  return input.riskFlags.map((f) => ({
    code: f.code,
    label: f.label || (RISK_FLAG_LABELS as Record<string, string>)[f.code] || f.code,
  }));
}

/** Bengali digits to ASCII. */
export function toAsciiDigits(value: string): string {
  return value.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
}

/**
 * Bangladeshi mobile number to international digits (880 + 10 digits starting with 1).
 * Accepts 01XXXXXXXXX, +8801XXXXXXXXX, 8801XXXXXXXXX and Bengali digits. Returns null when it is not a mobile number.
 */
export function bdPhoneToIntl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = toAsciiDigits(raw).replace(/\D/g, "");
  let local: string | null = null;
  if (/^01\d{9}$/.test(digits)) local = digits.slice(1);
  else if (/^8801\d{9}$/.test(digits)) local = digits.slice(3);
  else if (/^1\d{9}$/.test(digits)) local = digits;
  return local ? `880${local}` : null;
}

export function telHref(raw: string | null | undefined): string | null {
  const intl = bdPhoneToIntl(raw);
  return intl ? `tel:+${intl}` : null;
}

export function whatsappHref(raw: string | null | undefined, message?: string): string | null {
  const intl = bdPhoneToIntl(raw);
  if (!intl) return null;
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${intl}${text}`;
}

/** Message staff send to a customer who left items in the cart. Uses the real store name; no fake urgency. */
export function abandonedCartMessage(customerName: string | null | undefined, storeName: string): string {
  const greeting = customerName?.trim() ? `${customerName.trim()} ভাই/আপু,` : "আসসালামু আলাইকুম,";
  return `${greeting} ${storeName} থেকে আপনার কার্টে কিছু পণ্য রয়ে গেছে। অর্ডার সম্পন্ন করতে চাইলে জানাবেন, আমরা সাহায্য করব।`;
}

/** Shop name for print: Bengali name, then English name, then a neutral fallback. */
export function shopDisplayName(shop: { name: string | null; nameEn: string | null }): string {
  return shop.name || shop.nameEn || "দোকান";
}

/** Cash on delivery amount to collect (taka). Zero when settled. */
export function codAmountOf(amountDue: number): number {
  return amountDue > 0 ? amountDue : 0;
}

export interface InvoiceLine {
  name: string;
  variantLabel: string | null;
  sku: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

/** `GET /admin/orders/:orderNumber/invoice` (A05 order-invoice.ts `InvoiceView`). Money in taka. */
export interface InvoiceData {
  invoiceNumber: string;
  orderNumber: string;
  invoiceDate: string;
  /** Shop block as the API sends it (A05 InvoiceShop). Any field can be null until the owner fills Settings. */
  shop: { name: string | null; nameEn: string | null; phone: string | null; email: string | null; address: string | null };
  order: { status: string; statusLabel: string; placedAt: string };
  customer: { fullName: string; phone: string; email: string };
  shippingAddress: OrderAddress | null;
  billingAddress: OrderAddress | null;
  shippingMethod: string;
  payment: { method: string; methodLabel: string; status: string; statusLabel: string };
  lines: InvoiceLine[];
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  amountDue: number;
  currency: string;
  couponCode: string | null;
  note: string | null;
  amountInWordsBn: string;
  amountDueInWordsBn: string;
  trackingUrl: string;
}

/** Path data for a QR code (one SVG path, dark modules as unit squares). Pure string output: no HTML injection. */
export function qrPath(text: string): { size: number; d: string } {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  const parts: string[] = [];
  for (let row = 0; row < size; row += 1) {
    let col = 0;
    while (col < size) {
      if (!qr.isDark(row, col)) {
        col += 1;
        continue;
      }
      const start = col;
      while (col < size && qr.isDark(row, col)) col += 1;
      parts.push(`M${start} ${row}h${col - start}v1h-${col - start}z`);
    }
  }
  return { size, d: parts.join("") };
}

/**
 * Validation for the admin "today's deal" form (the server re-checks everything: list price, times, stock).
 * The deal starts now; endsAt is optional (server default: end of today, Asia/Dhaka). Returns Bengali field errors.
 */
export function validateDeal(input: {
  dealPrice: number | null;
  listPrice: number | null;
  endsAt: number | null;
  stockLimit: number | null;
  now: number;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.dealPrice === null || !Number.isFinite(input.dealPrice) || input.dealPrice <= 0) {
    errors.dealPrice = "সঠিক ডিল মূল্য দিন।";
  } else if (input.listPrice !== null && input.dealPrice >= input.listPrice) {
    errors.dealPrice = "ডিল মূল্য বর্তমান দামের চেয়ে কম হতে হবে।";
  }
  if (input.endsAt !== null && input.endsAt <= input.now) errors.endsAt = "শেষের সময় এখনকার পরে হতে হবে।";
  if (input.stockLimit !== null && (!Number.isInteger(input.stockLimit) || input.stockLimit < 1 || input.stockLimit > 100000)) {
    errors.stockLimit = "১ থেকে ১,০০,০০০ এর মধ্যে পূর্ণসংখ্যা দিন, অথবা ফাঁকা রাখুন।";
  }
  return errors;
}

export interface AdminCampaignProduct {
  id: string;
  productId: string;
  variantId: string | null;
  salePrice: number;
  stockLimit: number | null;
  soldCount: number;
}

/** A DAILY_DEAL campaign as the admin API returns it (campaigns.service toAdminCampaignDto). */
export interface AdminDealCampaign {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  products: AdminCampaignProduct[];
}

/** `GET /admin/deals/today` -> `{ deal }`: the running or next upcoming deal, or null. */
export interface AdminTodayDealResponse {
  deal: AdminDealCampaign | null;
}

/** `GET /admin/carts/abandoned` (A14 abandoned-carts.service.ts). */
export interface AbandonedCart {
  cartId: string;
  customer: { name: string; email: string; phone: string | null } | null;
  itemCount: number;
  subtotal: number;
  updatedAt: string;
}

/** `GET /admin/stock-alerts` item (A14 `adminList`). */
export interface StockAlertRow {
  id: string;
  email: string;
  userId: string | null;
  status: "PENDING" | "NOTIFIED";
  createdAt: string;
  notifiedAt: string | null;
  product: { id: string; name: string; slug: string };
  variant: { id: string; sku: string; label: string | null } | null;
  currentStock: number;
}

