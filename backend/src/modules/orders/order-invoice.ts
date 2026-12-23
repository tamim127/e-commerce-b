import { toPaisa } from "../checkout/domain/totals";
import { paisaToBanglaWords } from "./domain/bangla-words";
import { toOrderView, type AddressView, type OrderRow } from "./order-view";

/** Shop facts printed on invoices (A06 business settings; empty -> null). */
export interface InvoiceShop {
  name: string | null;
  nameEn: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
}

export const INVOICE_SHOP_KEYS = ["storeName", "storeNameEn", "contactPhone", "contactEmail", "address"] as const;

export function shopFromSettings(rows: Array<{ key: string; value: unknown }>): InvoiceShop {
  const get = (k: string) => {
    const v = rows.find((r) => r.key === k)?.value;
    return typeof v === "string" && v.trim() ? v.trim() : null;
  };
  return {
    name: get("storeName"),
    nameEn: get("storeNameEn"),
    phone: get("contactPhone"),
    email: get("contactEmail"),
    address: get("address"),
  };
}

const PAYMENT_METHOD_BN: Record<string, string> = {
  cod: "ক্যাশ অন ডেলিভারি",
  sslcommerz: "অনলাইন পেমেন্ট (SSLCommerz)",
  sandbox: "টেস্ট পেমেন্ট (sandbox)",
  card: "কার্ড",
  bkash: "বিকাশ",
  nagad: "নগদ",
};

const PAYMENT_STATUS_BN: Record<string, string> = {
  PENDING: "অপরিশোধিত",
  AUTHORIZED: "যাচাই চলছে",
  PAID: "পরিশোধিত",
  FAILED: "ব্যর্থ",
  CANCELLED: "বাতিল",
  PARTIALLY_REFUNDED: "আংশিক ফেরত",
  REFUNDED: "ফেরত দেওয়া হয়েছে",
};

export interface InvoiceView {
  invoiceNumber: string;
  orderNumber: string;
  invoiceDate: string;
  shop: InvoiceShop;
  order: { status: string; statusLabel: string; placedAt: string };
  customer: { fullName: string; phone: string; email: string };
  shippingAddress: AddressView | null;
  billingAddress: AddressView | null;
  shippingMethod: string;
  payment: { method: string; methodLabel: string; status: string; statusLabel: string };
  lines: Array<{ name: string; variantLabel: string | null; sku: string | null; unitPrice: number; quantity: number; lineTotal: number }>;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  /** Still to collect: total for an unpaid order (COD collection amount on the delivery label), 0 when paid or cancelled. */
  amountDue: number;
  currency: string;
  couponCode: string | null;
  note: string | null;
  amountInWordsBn: string;
  amountDueInWordsBn: string;
  /** Storefront tracking page for this order (the invoice prints it as a QR code). */
  trackingUrl: string;
}

export function toInvoiceView(row: OrderRow, shop: InvoiceShop, appUrl: string): InvoiceView {
  const v = toOrderView(row);
  const settled = ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(v.paymentStatus) || v.status === "CANCELLED";
  const totalPaisa = toPaisa(row.grandTotal);
  const duePaisa = settled ? 0 : totalPaisa;
  return {
    invoiceNumber: `INV-${v.orderNumber}`,
    orderNumber: v.orderNumber,
    invoiceDate: v.placedAt,
    shop,
    order: { status: v.status, statusLabel: v.statusLabel, placedAt: v.placedAt },
    customer: v.customer,
    shippingAddress: v.shippingAddress,
    billingAddress: v.billingAddress,
    shippingMethod: v.shippingMethod.name,
    payment: {
      method: v.paymentMethod,
      methodLabel: PAYMENT_METHOD_BN[v.paymentMethod] ?? v.paymentMethod,
      status: v.paymentStatus,
      statusLabel: PAYMENT_STATUS_BN[v.paymentStatus] ?? v.paymentStatus,
    },
    lines: v.items.map((i) => ({
      name: i.name,
      variantLabel: i.variantLabel,
      sku: i.sku,
      unitPrice: i.unitPrice,
      quantity: i.quantity,
      lineTotal: i.lineTotal,
    })),
    subtotal: v.subtotal,
    discount: v.discount,
    shipping: v.shipping,
    tax: v.tax,
    total: v.total,
    amountDue: duePaisa / 100,
    currency: v.currency,
    couponCode: v.couponCode,
    note: v.note,
    amountInWordsBn: paisaToBanglaWords(totalPaisa),
    amountDueInWordsBn: paisaToBanglaWords(duePaisa),
    trackingUrl: `${appUrl.replace(/\/+$/, "")}/track-order?order=${encodeURIComponent(v.orderNumber)}`,
  };
}
