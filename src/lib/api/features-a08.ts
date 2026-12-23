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

export interface InvoiceDto {
  shop?: { name?: string | null; address?: string | null; phone?: string | null; email?: string | null } | null;
  amountInWordsBn?: string | null;
  trackingUrl?: string | null;
  order?: OrderDto | null;
  paymentStatus?: string | null;
}

export interface InvoiceExtras {
  shop: { name: string; address: string; phone: string; email: string } | null;
  amountInWordsBn: string | null;
  trackingUrl: string | null;
  order: Order | null;
}

export const invoiceApi = {
  /** GET /me/orders/:n/invoice (owner or token). null = endpoint not available or no access. */
  async get(orderNumber: string, token?: string, opts: Signal = {}): Promise<InvoiceExtras | null> {
    try {
      const dto = await apiFetch<InvoiceDto>(`/me/orders/${encodeURIComponent(orderNumber)}/invoice`, { signal: opts.signal, ...tokenHeader(token) });
      const shop = dto?.shop;
      return {
        shop: shop ? { name: shop.name?.trim() ?? "", address: shop.address?.trim() ?? "", phone: shop.phone?.trim() ?? "", email: shop.email?.trim() ?? "" } : null,
        amountInWordsBn: dto?.amountInWordsBn?.trim() || null,
        trackingUrl: dto?.trackingUrl?.trim() || null,
        order: dto?.order ? mapOrder(dto.order) : null,
      };
    } catch (error) {
      if (isMissingEndpoint(error) || (error instanceof ApiError && (error.status === 401 || error.status === 403))) return null;
      throw error;
    }
  },
};
