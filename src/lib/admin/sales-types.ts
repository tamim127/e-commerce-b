/**
 * Response shapes of the sales admin APIs, mirrored from the backend:
 * - orders: backend/src/modules/orders/{orders-admin.service.ts,order-view.ts} (A05)
 * - customers: backend/src/modules/users/admin-users.service.ts (A03)
 * - coupons / campaigns: backend/src/modules/promotions/{coupon,campaigns}.service.ts (A04)
 * Dates arrive as ISO strings.
 */

export const ORDER_STATUSES = ["PENDING_PAYMENT", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED", "RETURNED"] as const;
export const PAYMENT_STATUSES = ["PENDING", "AUTHORIZED", "PAID", "FAILED", "CANCELLED", "PARTIALLY_REFUNDED", "REFUNDED"] as const;

export interface AdminOrderListItem {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentProvider: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  isGuest: boolean;
  itemCount: number;
  total: number;
  shippingMethod: string;
  placedAt: string;
  allowedTransitions: string[];
}

export interface OrderAddress {
  fullName: string;
  phone: string;
  email: string | null;
  division: string;
  district: string;
  upazila: string;
  addressLine: string;
  postalCode: string | null;
}

export interface OrderPayment {
  id: string;
  provider: string;
  method: string;
  status: string;
  amount: number;
  refundedAmount: number;
  attempt: number;
  paidAt: string | null;
  failureMessage: string | null;
  createdAt: string;
}

export interface AdminOrderDetail {
  id: string;
  orderNumber: string;
  status: string;
  statusLabel: string;
  paymentStatus: string;
  paymentMethod: string;
  shippingMethod: { id: string | null; code: string; name: string };
  customer: { fullName: string; email: string; phone: string };
  isGuest: boolean;
  userId: string | null;
  items: {
    id: string;
    productId: string | null;
    variantId: string | null;
    name: string;
    slug: string;
    sku: string | null;
    variantLabel: string | null;
    image: string | null;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }[];
  shippingAddress: OrderAddress | null;
  billingAddress: OrderAddress | null;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  currency: string;
  couponCode: string | null;
  note: string | null;
  cancelReason: string | null;
  cancellable: boolean;
  placedAt: string;
  updatedAt: string;
  payments: OrderPayment[];
  refunds: { id: string; paymentId: string | null; amount: number; reason: string; status: string; providerRefundId: string | null; processedAt: string | null; createdAt: string }[];
  timeline: { status: string; from: string | null; at: string; note: string | null; actorId: string | null }[];
  allowedTransitions: string[];
}

export interface CustomerListItem {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: string;
  emailVerified: boolean;
  orderCount: number;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface CustomerDetail extends CustomerListItem {
  roles: string[];
  addresses: { id: string; label: string; fullName: string; phone: string; division: string; district: string; upazila: string; addressLine: string; isDefault: boolean }[];
  recentOrders: { orderNumber: string; status: string; paymentStatus: string; grandTotal: number; createdAt: string }[];
}

export type CouponType = "PERCENT" | "FIXED" | "FREE_SHIPPING";

export interface AdminCoupon {
  id: string;
  code: string;
  type: CouponType;
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
  description: string | null;
  startsAt: string | null;
  expiresAt: string | null;
  usageLimit: number | null;
  perUserLimit: number | null;
  usedCount: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CampaignType = "FLASH_SALE" | "BANNER";

export interface CampaignProduct {
  id: string;
  productId: string;
  variantId: string | null;
  salePrice: number;
  stockLimit: number | null;
  soldCount: number;
}

export interface AdminCampaign {
  id: string;
  type: CampaignType;
  name: string;
  slug: string | null;
  title: string | null;
  subtitle: string | null;
  imageUrl: string | null;
  linkUrl: string | null;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
  products?: CampaignProduct[];
  productCount?: number;
}

export interface ProductPick {
  id: string;
  name: string;
  slug: string;
  price: number | null;
  sku: string | null;
  variants?: { id: string; sku: string; label: string | null; price: number | null; isActive?: boolean }[];
}

/** "YYYY-MM-DD" (a Dhaka calendar day) -> ISO instant at the start / end of that day in Asia/Dhaka. */
export function dhakaDayStartIso(day: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  return new Date(`${day}T00:00:00.000+06:00`).toISOString();
}

export function dhakaDayEndIso(day: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  return new Date(`${day}T23:59:59.999+06:00`).toISOString();
}

/** Taka still refundable on an order: paid minus already refunded, over PAID / PARTIALLY_REFUNDED payments. */
export function refundableAmount(payments: OrderPayment[]): number {
  const paisa = payments
    .filter((p) => p.status === "PAID" || p.status === "PARTIALLY_REFUNDED")
    .reduce((sum, p) => sum + Math.round(p.amount * 100) - Math.round(p.refundedAmount * 100), 0);
  return Math.max(0, paisa) / 100;
}
