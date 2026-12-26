/*
 * Frontend domain types. The NestJS API's wire shapes (src/lib/api/dto.ts) are mapped onto these by
 * src/lib/api/mappers.ts, so the UI never depends on the transport or on mock-only details.
 */

export type ID = string;

export type AttributeValue = string | number | boolean;

/** Flexible key/value attribute, e.g. { key: "fabric", label: "Fabric", value: "Cotton" }. */
export interface ProductAttribute {
  key: string;
  label: string;
  value: AttributeValue;
  unit?: string;
}

/** A purchasable variant. Options are free-form so any category can define its own axes. */
export interface ProductVariant {
  id: ID;
  sku: string;
  /** e.g. { color: "Black", size: "M" } */
  options: Record<string, string>;
  price: number;
  compareAtPrice?: number;
  /** Price before a running sale campaign (API `listPrice`); set only when it is above `price`. */
  listPrice?: number;
  stock: number;
  image?: string;
}

/** Declares which option axes a product offers (rendered as selectors on the detail page). */
export interface VariantOptionDefinition {
  key: string;
  label: string;
  values: string[];
  /** Optional swatch colours keyed by value, for colour pickers. */
  swatches?: Record<string, string>;
}

export interface Category {
  id: ID;
  slug: string;
  name: string;
  nameEn: string;
  description: string;
  image: string;
  icon: string;
  parentId: ID | null;
  /** Filter attributes shown in the category sidebar, e.g. ["fabric", "size"]. */
  filterableAttributes: string[];
  order: number;
}

export interface Brand {
  id: ID;
  slug: string;
  name: string;
  logo: string;
  isFeatured: boolean;
}

export interface Review {
  id: ID;
  productId: ID;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
  verifiedPurchase: boolean;
}

export interface Product {
  id: ID;
  name: string;
  slug: string;
  description: string;
  categoryId: ID;
  brandId: ID;
  /** Display name of the brand, stored on the product so any source (mock or API) works. */
  brandName: string;
  /** Display name of the category when the source sends it (API product DTOs do); cards fall back to it. */
  categoryName?: string;
  images: string[];
  price: number;
  compareAtPrice?: number;
  stock: number;
  rating: number;
  reviewsCount: number;
  attributes: ProductAttribute[];
  variantOptions: VariantOptionDefinition[];
  variants: ProductVariant[];
  tags: string[];
  isFeatured: boolean;
  isActive: boolean;
  createdAt: string;
  /** Delivery promise in days, used on the product page. */
  deliveryDays: number;
  /**
   * Running sale campaign that sets `price` (from the API's `flashSale` + `listPrice`). `listPrice` is the price without the
   * sale. Display only: cart and checkout always price on the server.
   */
  sale?: ProductSale;
}

export interface ProductSale {
  campaignId: string;
  /** ISO end of the campaign; after it the storefront shows `listPrice` again (the server stops the discount). */
  endsAt: string;
  listPrice: number;
}

export interface CartItem {
  /** Unique line id: productId + variantId. */
  lineId: string;
  productId: ID;
  variantId: ID | null;
  quantity: number;
}

export interface WishlistItem {
  productId: ID;
  addedAt: string;
}

export interface Address {
  id: ID;
  label: string;
  fullName: string;
  phone: string;
  division: string;
  district: string;
  upazila: string;
  addressLine: string;
  isDefault: boolean;
}

export interface Customer {
  id: ID;
  fullName: string;
  email: string;
  phone: string;
  addresses: Address[];
  createdAt: string;
}

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "returned";

export type PaymentMethod = "cod" | "bkash" | "nagad" | "card";

export type DeliveryMethod = "standard" | "express" | "pickup";

export interface OrderItem {
  productId: ID;
  variantId: ID | null;
  name: string;
  image: string;
  unitPrice: number;
  quantity: number;
  variantLabel?: string;
}

/** Payment state as reported by the API (never inferred in the browser). */
export type PaymentStatus = "pending" | "authorized" | "paid" | "failed" | "refunded" | "partially_refunded" | "cancelled";

/** A "send money" proof (bKash / Nagad / Rocket): the customer's TrxID, checked by staff. */
export interface PaymentProofInfo {
  id: string;
  /** FULL_PAYMENT: the whole order was paid by send money. DELIVERY_ADVANCE: the delivery charge of a cash-on-delivery order. */
  purpose: "FULL_PAYMENT" | "DELIVERY_ADVANCE";
  wallet: "BKASH" | "NAGAD" | "ROCKET";
  amount: number;
  senderNumber: string;
  receiverNumber: string;
  trxId: string;
  status: "SUBMITTED" | "VERIFIED" | "REJECTED";
  reviewNote: string | null;
  createdAt: string;
}

export interface Order {
  id: ID;
  orderNumber: string;
  customerId: ID;
  items: OrderItem[];
  shippingAddress: Address;
  /** Demo values are the PaymentMethod union; the API may use its own provider codes. */
  paymentMethod: PaymentMethod | (string & {});
  /** Demo values are the DeliveryMethod union; the API returns its shipping-method code. */
  deliveryMethod: DeliveryMethod | (string & {});
  /** Display names supplied by the API (production); demo derives them from the option lists. */
  paymentMethodLabel?: string;
  deliveryMethodLabel?: string;
  paymentStatus?: PaymentStatus;
  tax?: number;
  canCancel?: boolean;
  status: OrderStatus;
  subtotal: number;
  discount: number;
  deliveryCharge: number;
  total: number;
  couponCode?: string;
  createdAt: string;
  timeline: { status: OrderStatus; at: string; note: string }[];
  /** Courier parcel (API mode only): null/absent before the shop books one. */
  shipment?: ShipmentInfo | null;
  /** Send-money proofs (API mode only). */
  paymentProofs?: PaymentProofInfo[];
}

export type ShipmentStatus =
  | "CREATED"
  | "PICKUP_PENDING"
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "HOLD"
  | "DELIVERED"
  | "PARTIALLY_DELIVERED"
  | "RETURNING"
  | "RETURNED"
  | "CANCELLED"
  | "UNKNOWN";

export interface ShipmentInfo {
  courier: "REDX" | "STEADFAST" | (string & {});
  courierName: string;
  trackingId: string;
  /** Booked on the courier test system (never picked up). */
  sandbox: boolean;
  status: ShipmentStatus;
  statusLabel: string;
  updatedAt: string;
  events: { status: ShipmentStatus | null; label: string; at: string }[];
}

export type CouponType = "percent" | "fixed" | "delivery";

export interface Coupon {
  code: string;
  type: CouponType;
  value: number;
  /** Minimum subtotal required to use the coupon. */
  minSubtotal: number;
  /** Maximum discount for percent coupons. */
  maxDiscount?: number;
  description: string;
  expiresAt: string;
  isActive: boolean;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
