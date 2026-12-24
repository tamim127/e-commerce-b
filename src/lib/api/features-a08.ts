/**
 * Features v2 API calls owned by Agent 08 (engineering/FEATURES_V2.md #15-#18). Browser calls through the
 * same-origin rewrite. Endpoints that are not deployed yet answer 404/405; the `*OrNull` helpers turn that into
 * `null` so the UI can show a graceful "not available yet" state instead of an error.
 */
import { ApiError } from "@/types/api";
import type { Order } from "@/types";
import { apiFetch } from "./client";
import type { OrderDto } from "./dto";
import { mapOrder } from "./mappers";

type Signal = { signal?: AbortSignal };

const toNumber = (v: unknown, fallback = 0): number => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? n : fallback;
};
const optionalNumber = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number.isFinite(toNumber(v, Number.NaN)) ? toNumber(v) : null);

/** 404/405/501 from a v2 endpoint that the running API does not have yet. */
export function isMissingEndpoint(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 405 || error.status === 501);
}

async function orNull<T>(task: () => Promise<T>): Promise<T | null> {
  try {
    return await task();
  } catch (error) {
    if (isMissingEndpoint(error)) return null;
    throw error;
  }
}

const tokenHeader = (token?: string) => (token ? { headers: { "x-order-token": token } } : {});

// ---------- #15 coupon wallet ----------

export interface WalletCouponDto {
  code: string;
  title?: string | null;
  type?: string | null;
  value?: number | string | null;
  minSubtotal?: number | string | null;
  maxDiscount?: number | string | null;
  endsAt?: string | null;
  applicable?: boolean | null;
  reason?: string | null;
  estimatedDiscount?: number | string | null;
}

export interface WalletCoupon {
  code: string;
  title: string;
  type: "percent" | "fixed" | "free_shipping" | "other";
  value: number;
  minSubtotal: number | null;
  maxDiscount: number | null;
  endsAt: string | null;
  applicable: boolean;
  /** Why it does not apply to the current cart (server text), when not applicable. */
  reason: string | null;
  estimatedDiscount: number;
}

const COUPON_TYPES: Record<string, WalletCoupon["type"]> = {
  percent: "percent",
  percentage: "percent",
  fixed: "fixed",
  amount: "fixed",
  free_shipping: "free_shipping",
  freeshipping: "free_shipping",
  delivery: "free_shipping",
};

export function mapWalletCoupon(dto: WalletCouponDto): WalletCoupon | null {
  const code = dto?.code?.trim().toUpperCase();
  if (!code) return null;
  return {
    code,
    title: dto.title?.trim() || code,
    type: COUPON_TYPES[(dto.type ?? "").toLowerCase().replace(/[\s-]/g, "_")] ?? "other",
    value: Math.max(0, toNumber(dto.value)),
    minSubtotal: optionalNumber(dto.minSubtotal),
    maxDiscount: optionalNumber(dto.maxDiscount),
    endsAt: dto.endsAt || null,
    applicable: Boolean(dto.applicable),
    reason: dto.applicable ? null : dto.reason?.trim() || null,
    estimatedDiscount: Math.max(0, toNumber(dto.estimatedDiscount)),
  };
}

/** Applicable first (largest saving first), then the rest by expiry. */
export function sortWallet(coupons: WalletCoupon[]): WalletCoupon[] {
  return [...coupons].sort((a, b) => {
    if (a.applicable !== b.applicable) return a.applicable ? -1 : 1;
    if (a.applicable) return b.estimatedDiscount - a.estimatedDiscount;
    return (a.endsAt ?? "9999").localeCompare(b.endsAt ?? "9999");
  });
}

export const couponWalletApi = {
  /** GET /me/coupons (signed in). null = endpoint not available. */
  async list(opts: Signal = {}): Promise<WalletCoupon[] | null> {
    return orNull(async () => {
      const data = await apiFetch<{ items?: WalletCouponDto[] } | WalletCouponDto[]>("/me/coupons", { signal: opts.signal });
      const items = Array.isArray(data) ? data : data?.items ?? [];
      return sortWallet(items.map(mapWalletCoupon).filter((c): c is WalletCoupon => c !== null));
    });
  },
  /** GET /cart/coupons/best (guest or signed in). null = endpoint not available. */
  async best(opts: Signal = {}): Promise<{ code: string | null; estimatedDiscount: number } | null> {
    return orNull(async () => {
      const data = await apiFetch<{ code?: string | null; estimatedDiscount?: number | string | null }>("/cart/coupons/best", { signal: opts.signal });
      const code = data?.code?.trim().toUpperCase() || null;
      return { code, estimatedDiscount: code ? Math.max(0, toNumber(data?.estimatedDiscount)) : 0 };
    });
  },
};

// ---------- #16 back in stock ----------

export interface StockAlertDto {
  id: string;
  productId?: string | null;
  variantId?: string | null;
  product?: { id?: string; slug?: string; name?: string; image?: string | { url?: string } | null; images?: Array<string | { url?: string }> | null } | null;
  variantLabel?: string | null;
  variant?: { label?: string | null; name?: string | null } | null;
  createdAt?: string | null;
  notifiedAt?: string | null;
  status?: string | null;
}

export interface StockAlert {
  id: string;
  productId: string;
  productSlug: string | null;
  productName: string;
  image: string | undefined;
  variantLabel: string | null;
  createdAt: string | null;
  notified: boolean;
}

export function mapStockAlert(dto: StockAlertDto): StockAlert | null {
  if (!dto?.id) return null;
  const pic = dto.product?.image ?? dto.product?.images?.[0];
  return {
    id: dto.id,
    productId: dto.productId ?? dto.product?.id ?? "",
    productSlug: dto.product?.slug ?? null,
    productName: dto.product?.name ?? "পণ্য",
    image: (typeof pic === "string" ? pic : pic?.url)?.trim() || undefined,
    variantLabel: dto.variantLabel ?? dto.variant?.label ?? dto.variant?.name ?? null,
    createdAt: dto.createdAt ?? null,
    notified: Boolean(dto.notifiedAt) || dto.status?.toUpperCase() === "NOTIFIED",
  };
}

export const stockAlertsApi = {
  /** POST /products/:productId/stock-alerts -> 202. Guests must send an email; signed-in users use the account email. */
  async create(productId: string, input: { variantId?: string | null; email?: string }): Promise<void> {
    await apiFetch<unknown>(`/products/${encodeURIComponent(productId)}/stock-alerts`, {
      method: "POST",
      json: { ...(input.variantId ? { variantId: input.variantId } : {}), ...(input.email ? { email: input.email.trim() } : {}) },
    });
  },
  /** GET /me/stock-alerts. null = endpoint not available. */
  async list(opts: Signal = {}): Promise<StockAlert[] | null> {
    return orNull(async () => {
      const data = await apiFetch<{ items?: StockAlertDto[] } | StockAlertDto[]>("/me/stock-alerts", { signal: opts.signal });
      const items = Array.isArray(data) ? data : data?.items ?? [];
      return items.map(mapStockAlert).filter((a): a is StockAlert => a !== null);
    });
  },
  async remove(id: string): Promise<void> {
    await apiFetch<void>(`/me/stock-alerts/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
};

// ---------- #17 cancel order ----------

export const orderActionsApi = {
  /** POST /me/orders/:n/cancel { reason? } — the owner (cookie) or a guest with the order access token. */
  async cancel(orderNumber: string, reason: string | undefined, token?: string): Promise<Order> {
    const trimmed = reason?.trim();
    return mapOrder(
      await apiFetch<OrderDto>(`/me/orders/${encodeURIComponent(orderNumber)}/cancel`, {
        method: "POST",
        json: trimmed ? { reason: trimmed.slice(0, 500) } : {},
        ...tokenHeader(token),
      }),
    );
  },
};

// ---------- #18 invoice ----------

/** GET /me/orders/:n/invoice (backend InvoiceView). Money in Taka. */
export interface InvoiceDto {
  invoiceNumber?: string | null;
  orderNumber?: string | null;
  invoiceDate?: string | null;
  shop?: { name?: string | null; address?: string | null; phone?: string | null; email?: string | null } | null;
  order?: { status?: string | null; statusLabel?: string | null; placedAt?: string | null } | null;
  customer?: { fullName?: string | null; email?: string | null; phone?: string | null } | null;
  shippingAddress?: { fullName?: string | null; phone?: string | null; addressLine?: string | null; upazila?: string | null; district?: string | null; division?: string | null } | null;
  shippingMethod?: string | null;
  payment?: { method?: string | null; methodLabel?: string | null; status?: string | null; statusLabel?: string | null } | null;
  lines?: Array<{ name?: string | null; variantLabel?: string | null; sku?: string | null; unitPrice?: number | string | null; quantity?: number | string | null; lineTotal?: number | string | null }> | null;
  subtotal?: number | string | null;
  discount?: number | string | null;
  shipping?: number | string | null;
  tax?: number | string | null;
  total?: number | string | null;
  amountDue?: number | string | null;
  currency?: string | null;
  couponCode?: string | null;
  amountInWordsBn?: string | null;
  trackingUrl?: string | null;
}

export interface InvoiceLine {
  name: string;
  variantLabel: string | null;
  sku: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface InvoiceView {
  invoiceNumber: string;
  orderNumber: string;
  invoiceDate: string;
  /** Shop facts from business settings; null when none are set. */
  shop: { name: string; address: string; phone: string; email: string } | null;
  status: string;
  statusLabel: string;
  placedAt: string;
  customer: { fullName: string; email: string; phone: string };
  shippingAddress: { fullName: string; phone: string; addressLine: string; upazila: string; district: string; division: string };
  shippingMethod: string;
  paymentMethodLabel: string;
  paymentStatus: string;
  paymentStatusLabel: string;
  lines: InvoiceLine[];
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  amountDue: number;
  currency: string;
  couponCode: string | null;
  /** Amount in Bangla words (server); null when the API does not send it. */
  amountInWordsBn: string | null;
  trackingUrl: string | null;
}

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const textOrNull = (v: unknown): string | null => text(v) || null;

export function mapInvoice(dto: InvoiceDto): InvoiceView {
  const shopName = text(dto.shop?.name);
  const shopAddress = text(dto.shop?.address);
  const shopPhone = text(dto.shop?.phone);
  const shopEmail = text(dto.shop?.email);
  const shop = shopName || shopAddress || shopPhone || shopEmail ? { name: shopName, address: shopAddress, phone: shopPhone, email: shopEmail } : null;
  const orderNumber = text(dto.orderNumber);
  const addr = dto.shippingAddress;
  return {
    invoiceNumber: text(dto.invoiceNumber) || `INV-${orderNumber}`,
    orderNumber,
    invoiceDate: text(dto.invoiceDate),
    shop,
    status: text(dto.order?.status),
    statusLabel: text(dto.order?.statusLabel),
    placedAt: text(dto.order?.placedAt) || text(dto.invoiceDate),
    customer: { fullName: text(dto.customer?.fullName), email: text(dto.customer?.email), phone: text(dto.customer?.phone) },
    shippingAddress: {
      fullName: text(addr?.fullName),
      phone: text(addr?.phone),
      addressLine: text(addr?.addressLine),
      upazila: text(addr?.upazila),
      district: text(addr?.district),
      division: text(addr?.division),
    },
    shippingMethod: text(dto.shippingMethod),
    paymentMethodLabel: text(dto.payment?.methodLabel) || text(dto.payment?.method),
    paymentStatus: text(dto.payment?.status),
    paymentStatusLabel: text(dto.payment?.statusLabel),
    lines: (dto.lines ?? []).map((l) => ({
      name: text(l.name),
      variantLabel: textOrNull(l.variantLabel),
      sku: textOrNull(l.sku),
      unitPrice: toNumber(l.unitPrice),
      quantity: Math.max(0, Math.trunc(toNumber(l.quantity))),
      lineTotal: toNumber(l.lineTotal),
    })),
    subtotal: toNumber(dto.subtotal),
    discount: toNumber(dto.discount),
    shipping: toNumber(dto.shipping),
    tax: toNumber(dto.tax),
    total: toNumber(dto.total),
    amountDue: toNumber(dto.amountDue, toNumber(dto.total)),
    currency: text(dto.currency) || "BDT",
    couponCode: textOrNull(dto.couponCode),
    amountInWordsBn: textOrNull(dto.amountInWordsBn),
    trackingUrl: textOrNull(dto.trackingUrl),
  };
}

export const invoiceApi = {
  /** GET /me/orders/:n/invoice (owner cookie, or the guest order token). null = not available or no access. */
  async get(orderNumber: string, token?: string, opts: Signal = {}): Promise<InvoiceView | null> {
    try {
      const dto = await apiFetch<InvoiceDto>(`/me/orders/${encodeURIComponent(orderNumber)}/invoice`, { signal: opts.signal, ...tokenHeader(token) });
      return dto ? mapInvoice(dto) : null;
    } catch (error) {
      if (isMissingEndpoint(error) || (error instanceof ApiError && (error.status === 401 || error.status === 403))) return null;
      throw error;
    }
  },
};
