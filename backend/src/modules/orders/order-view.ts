import type { Prisma } from "../../generated/prisma/client";
import { paisaToTaka, toPaisa } from "../checkout/domain/totals";
import { isOrderCancellableByCustomer, ORDER_STATUS_LABELS_BN, type OrderStatusValue } from "./domain/order-state-machine";
import { maskName } from "./domain/security";
import { toProofView, type PaymentProofView } from "../payments/payment-proofs.service";
import {
  currentShipment,
  shipmentInclude,
  toPublicShipmentView,
  type PublicShipmentView,
  type ShipmentRow,
} from "../courier/domain/shipment-view";

export const orderInclude = {
  items: { orderBy: { createdAt: "asc" as const } },
  addresses: true,
  statusHistory: { orderBy: { createdAt: "asc" as const } },
  payments: { orderBy: { createdAt: "desc" as const } },
  paymentProofs: { orderBy: { createdAt: "asc" as const } },
  refunds: { orderBy: { createdAt: "asc" as const } },
  shipments: { include: shipmentInclude, orderBy: { createdAt: "desc" as const } },
} satisfies Prisma.OrderInclude;

export type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

const taka = (d: { toString(): string }) => paisaToTaka(toPaisa(d));

export interface AddressView {
  fullName: string;
  phone: string;
  email: string | null;
  division: string;
  district: string;
  upazila: string;
  addressLine: string;
  postalCode: string | null;
}

export interface PaymentView {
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

export interface OrderView {
  id: string;
  orderNumber: string;
  status: OrderStatusValue;
  statusLabel: string;
  paymentStatus: string;
  /** Lower-case method as the storefront uses it: cod | sandbox | card | bkash | nagad | sslcommerz. */
  paymentMethod: string;
  shippingMethod: { id: string | null; code: string; name: string };
  customer: { fullName: string; email: string; phone: string };
  isGuest: boolean;
  items: Array<{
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
  }>;
  shippingAddress: AddressView | null;
  billingAddress: AddressView | null;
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
  createdAt: string;
  timeline: Array<{ status: string; at: string; note: string | null }>;
  payment: PaymentView | null;
  /** Send-money proofs (bKash / Nagad / Rocket): the full payment, or the delivery-charge advance of a COD order. */
  paymentProofs: PaymentProofView[];
  /** Courier parcel (active, else latest); null before booking. */
  shipment: PublicShipmentView | null;
}

export interface AdminOrderView extends OrderView {
  userId: string | null;
  payments: PaymentView[];
  refunds: Array<{
    id: string;
    paymentId: string | null;
    amount: number;
    reason: string;
    status: string;
    providerRefundId: string | null;
    actorId: string | null;
    processedAt: string | null;
    createdAt: string;
  }>;
  timeline: Array<{ status: string; from: string | null; at: string; note: string | null; actorId: string | null }>;
  ip: string | null;
  updatedAt: string;
}

const PROVIDER_TO_METHOD: Record<string, string> = {
  COD: "cod",
  SANDBOX: "sandbox",
  STRIPE: "card",
  SSLCOMMERZ: "sslcommerz",
  BKASH: "bkash",
  NAGAD: "nagad",
  ROCKET: "rocket",
};
export const methodForProvider = (provider: string) => PROVIDER_TO_METHOD[provider] ?? provider.toLowerCase();

function address(row: OrderRow, type: "SHIPPING" | "BILLING"): AddressView | null {
  const a = row.addresses.find((x) => x.type === type);
  return a
    ? {
        fullName: a.fullName,
        phone: a.phone,
        email: a.email,
        division: a.division,
        district: a.district,
        upazila: a.upazila,
        addressLine: a.addressLine,
        postalCode: a.postalCode,
      }
    : null;
}

function payment(p: OrderRow["payments"][number]): PaymentView {
  return {
    id: p.id,
    provider: p.provider,
    method: methodForProvider(p.provider),
    status: p.status,
    amount: taka(p.amount),
    refundedAmount: taka(p.refundedAmount),
    attempt: p.attempt,
    paidAt: p.paidAt?.toISOString() ?? null,
    failureMessage: p.failureMessage,
    createdAt: p.createdAt.toISOString(),
  };
}

export function toOrderView(row: OrderRow): OrderView {
  const status = row.status as OrderStatusValue;
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    status,
    statusLabel: ORDER_STATUS_LABELS_BN[status],
    paymentStatus: row.paymentStatus,
    paymentMethod: methodForProvider(row.paymentProvider),
    shippingMethod: { id: row.shippingMethodId, code: row.shippingMethodCode, name: row.shippingMethodName },
    customer: { fullName: row.customerName, email: row.customerEmail, phone: row.customerPhone },
    isGuest: row.userId === null,
    items: row.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      variantId: i.variantId,
      name: i.productName,
      slug: i.productSlug,
      sku: i.sku,
      variantLabel: i.variantLabel,
      image: i.imageUrl,
      unitPrice: taka(i.unitPrice),
      quantity: i.quantity,
      lineTotal: taka(i.lineTotal),
    })),
    shippingAddress: address(row, "SHIPPING"),
    billingAddress: address(row, "BILLING"),
    subtotal: taka(row.subtotal),
    discount: taka(row.discountTotal),
    shipping: taka(row.shippingTotal),
    tax: taka(row.taxTotal),
    total: taka(row.grandTotal),
    currency: row.currency,
    couponCode: row.couponCode,
    note: row.note,
    cancelReason: row.cancelReason,
    /** Customer may cancel (POST /me/orders/:n/cancel): before processing only. Staff use allowedTransitions. */
    cancellable: isOrderCancellableByCustomer(status),
    placedAt: row.placedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    timeline: row.statusHistory.map((h) => ({ status: h.toStatus, at: h.createdAt.toISOString(), note: h.note })),
    payment: row.payments[0] ? payment(row.payments[0]) : null,
    paymentProofs: row.paymentProofs.map(toProofView),
    shipment: shipmentFor(row.shipments),
  };
}

export function toAdminOrderView(row: OrderRow): AdminOrderView {
  return {
    ...toOrderView(row),
    userId: row.userId,
    payments: row.payments.map(payment),
    refunds: row.refunds.map((r) => ({
      id: r.id,
      paymentId: r.paymentId,
      amount: taka(r.amount),
      reason: r.reason,
      status: r.status,
      providerRefundId: r.providerRefundId,
      actorId: r.actorId,
      processedAt: r.processedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
    timeline: row.statusHistory.map((h) => ({
      status: h.toStatus,
      from: h.fromStatus,
      at: h.createdAt.toISOString(),
      note: h.note,
      actorId: h.actorId,
    })),
    ip: row.ip,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Public tracking view: status timeline, masked name and order total only (no address, phone, email, item prices). */
export function toTrackingView(
  row: Pick<
    OrderRow,
    | "orderNumber"
    | "status"
    | "paymentStatus"
    | "customerName"
    | "placedAt"
    | "grandTotal"
    | "shippingMethodName"
    | "statusHistory"
    | "items"
  > & { shipments?: ShipmentRow[] },
) {
  const status = row.status as OrderStatusValue;
  return {
    orderNumber: row.orderNumber,
    status,
    statusLabel: ORDER_STATUS_LABELS_BN[status],
    paymentStatus: row.paymentStatus,
    customerName: maskName(row.customerName),
    placedAt: row.placedAt.toISOString(),
    shippingMethod: row.shippingMethodName,
    itemCount: row.items.reduce((s, i) => s + i.quantity, 0),
    /** Grand total in Taka (number); same value as OrderView.total. No line prices are exposed. */
    total: taka(row.grandTotal),
    timeline: row.statusHistory.map((h) => ({ status: h.toStatus, at: h.createdAt.toISOString(), note: h.note })),
    shipment: shipmentFor(row.shipments ?? []),
  };
}

/** Courier parcel shown to the customer: the active one, else the latest (null before booking). */
function shipmentFor(rows: readonly ShipmentRow[]): PublicShipmentView | null {
  const s = currentShipment(rows);
  return s ? toPublicShipmentView(s) : null;
}
