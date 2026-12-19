/*
 * Domain types. These mirror the shape a future NestJS + MongoDB API will
 * return, so the UI never depends on mock-only details.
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
  | "cancelled";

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

export interface Order {
  id: ID;
  orderNumber: string;
  customerId: ID;
  items: OrderItem[];
  shippingAddress: Address;
  paymentMethod: PaymentMethod;
  deliveryMethod: DeliveryMethod;
  status: OrderStatus;
  subtotal: number;
  discount: number;
  deliveryCharge: number;
  total: number;
  couponCode?: string;
  createdAt: string;
  timeline: { status: OrderStatus; at: string; note: string }[];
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
