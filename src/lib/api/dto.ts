/**
 * Wire shapes of the NestJS API (`/api/v1`), as fixed in engineering/API_CONTRACTS.md and the per-module
 * contracts (engineering/contracts/api-*.md). The storefront never renders these directly: `mappers.ts`
 * turns them into the frontend domain types in `src/types/index.ts`.
 *
 * Fields the contract leaves open are optional here, and the mappers tolerate their absence, so a backend
 * that returns a little more or less than documented does not break a page (a record that cannot be mapped
 * is skipped and logged).
 */

export interface PageDto<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ImageDto {
  url: string;
  alt?: string | null;
}

export interface RefDto {
  id: string;
  slug?: string;
  name?: string;
  nameEn?: string | null;
}

export interface AttributeDto {
  key: string;
  label?: string;
  value: string | number | boolean;
  unit?: string | null;
}

export interface VariantOptionDto {
  key: string;
  label?: string;
  values: string[];
  swatches?: Record<string, string> | null;
}

export interface VariantDto {
  id: string;
  sku?: string | null;
  options?: Record<string, string> | null;
  price: number | string;
  compareAtPrice?: number | string | null;
  /** Effective (campaign) price, when the backend applies a flash sale. */
  salePrice?: number | string | null;
  /** Price before any campaign (the API's `price` is already the effective price). */
  listPrice?: number | string | null;
  stock?: number | null;
  image?: string | ImageDto | null;
}

/** `GET /products` item. */
export interface ProductSummaryDto {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  shortDescription?: string | null;
  brand?: RefDto | null;
  brandId?: string | null;
  brandName?: string | null;
  category?: RefDto | null;
  categoryId?: string | null;
  images?: Array<string | ImageDto> | null;
  image?: string | ImageDto | null;
  thumbnail?: string | ImageDto | null;
  price: number | string;
  compareAtPrice?: number | string | null;
  salePrice?: number | string | null;
  stock?: number | null;
  inStock?: boolean;
  rating?: number | string | null;
  ratingAverage?: number | string | null;
  reviewsCount?: number | null;
  reviewCount?: number | null;
  tags?: string[] | null;
  isFeatured?: boolean;
  isActive?: boolean;
  status?: string;
  createdAt?: string;
  publishedAt?: string | null;
  deliveryDays?: number | null;
  attributes?: AttributeDto[] | null;
  variantOptions?: VariantOptionDto[] | null;
  variants?: VariantDto[] | null;
  /** Price before any campaign. */
  listPrice?: number | string | null;
  /** The running flash-sale campaign that prices this product, if any. */
  flashSale?: { campaignId: string; endsAt: string } | null;
}

/** `GET /products/:slug`. */
export type ProductDetailDto = ProductSummaryDto;

export interface FacetsDto {
  brands?: Array<{ id?: string; slug?: string; name: string; count?: number }>;
  priceRange?: { min: number; max: number } | null;
  attributes?: Array<{ key: string; label?: string; values: Array<string | { value: string; count?: number }> }>;
}

export type ProductListDto = PageDto<ProductSummaryDto> & { facets?: FacetsDto };

export interface CategoryDto {
  id: string;
  slug: string;
  name: string;
  nameEn?: string | null;
  description?: string | null;
  image?: string | ImageDto | null;
  icon?: string | null;
  parentId?: string | null;
  filterableAttributes?: string[] | null;
  sortOrder?: number | null;
  order?: number | null;
  productCount?: number | null;
  children?: CategoryDto[] | null;
}

export interface BrandDto {
  id: string;
  slug: string;
  name: string;
  logo?: string | ImageDto | null;
  isFeatured?: boolean;
  productCount?: number | null;
}

export interface ReviewDto {
  id: string;
  productId?: string;
  authorName?: string | null;
  author?: { fullName?: string | null; name?: string | null } | null;
  rating: number;
  title?: string | null;
  body?: string | null;
  comment?: string | null;
  createdAt: string;
  verifiedPurchase?: boolean;
  isVerifiedPurchase?: boolean;
}

export interface SuggestionsDto {
  products?: Array<{ slug: string; name: string; image?: string | ImageDto | null; price?: number | string | null }>;
  categories?: Array<{ slug: string; name: string }>;
  brands?: Array<{ slug: string; name: string }>;
}

export interface CampaignsDto {
  flashSale?: {
    id?: string;
    name?: string;
    title?: string | null;
    subtitle?: string | null;
    startsAt: string;
    endsAt: string;
    products?: ProductSummaryDto[];
  } | null;
  banners?: Array<{ id: string; title?: string; subtitle?: string | null; image?: string | ImageDto | null; href?: string | null; position?: string | null }>;
  serverTime?: string;
}

// ---------- auth / account ----------

export interface SessionUserDto {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  emailVerified?: boolean;
  roles?: string[];
  permissions?: string[];
  createdAt?: string;
}

export interface ProfileDto {
  id?: string;
  fullName: string;
  email: string;
  phone?: string | null;
  emailVerified?: boolean;
  createdAt?: string;
}

export interface AddressDto {
  id: string;
  label?: string | null;
  fullName: string;
  phone: string;
  division: string;
  district: string;
  upazila: string;
  addressLine: string;
  isDefault?: boolean;
}

export interface SessionDto {
  id: string;
  createdAt: string;
  lastUsedAt?: string | null;
  lastSeenAt?: string | null;
  expiresAt?: string | null;
  userAgent?: string | null;
  ip?: string | null;
  current?: boolean;
  isCurrent?: boolean;
}

// ---------- cart / wishlist ----------

export interface CartLineDto {
  id: string;
  productId?: string;
  variantId?: string | null;
  product: ProductSummaryDto;
  variant?: VariantDto | null;
  quantity: number;
  unitPrice: number | string;
  compareAtPrice?: number | string | null;
  /** Price of this line without the running sale campaign (the "before" price the product page shows). */
  listPrice?: number | string | null;
  lineTotal: number | string;
  available: boolean | number;
  /** A04: how many of the requested units can be bought now. */
  availableQuantity?: number;
  /** e.g. OUT_OF_STOCK, INSUFFICIENT_STOCK, PRICE_CHANGED, UNAVAILABLE */
  issue?: string | { code: string; message?: string } | null;
  /** A04: Bengali text for the issue. */
  issueMessage?: string | null;
}

export interface CartCouponDto {
  code: string;
  description?: string | null;
  type?: string;
  value?: number | string;
  discount?: number | string;
  freeShipping?: boolean;
}

export interface CartDto {
  id?: string;
  lines: CartLineDto[];
  subtotal: number | string;
  discount: number | string;
  coupon?: CartCouponDto | string | null;
  couponError?: string | null;
  itemCount: number;
  /** A04: any line unavailable/reduced; checkout must be blocked until the shopper reviews the cart. */
  hasIssues?: boolean;
}

export interface WishlistItemDto {
  productId: string;
  product?: ProductSummaryDto;
  addedAt?: string;
  createdAt?: string;
}

export type WishlistDto = WishlistItemDto[] | { items: WishlistItemDto[] };

// ---------- checkout / orders / payments ----------

export interface ShippingMethodDto {
  id: string;
  code?: string;
  name: string;
  description?: string | null;
  fee?: number | string | null;
  price?: number | string | null;
  estimate?: string | null;
  freeAbove?: number | string | null;
  /** A05 names */
  baseRate?: number | string | null;
  freeShippingThreshold?: number | string | null;
  minDeliveryDays?: number | null;
  maxDeliveryDays?: number | null;
}

export interface PaymentMethodDto {
  /** A05: storefront method id (cod | sandbox | card | bkash | nagad | sslcommerz). */
  method?: string;
  code?: string;
  simulated?: boolean;
  reason?: string;
  name?: string;
  label?: string;
  description?: string | null;
  enabled?: boolean;
  provider?: string;
  /** Manual wallet (bKash / Nagad / Rocket send money): the store's number customers send to. */
  manual?: { receiver: string; accountType?: string };
  /** Cash on delivery only: the delivery charge is paid in advance with one of these wallets. */
  advance?: { mode: "delivery"; wallets: Array<{ method: string; provider?: string; name: string; receiver: string }> };
}

export interface QuoteAddressDto {
  fullName?: string;
  phone?: string;
  division: string;
  district: string;
  upazila: string;
  addressLine?: string;
}

export interface CheckoutQuoteDto {
  subtotal: number | string;
  discount: number | string;
  shipping?: number | string;
  shippingFee?: number | string;
  tax?: number | string | null;
  total: number | string;
  couponCode?: string | null;
  couponError?: string | null;
  coupon?: { code: string; applied?: boolean; discount?: number | string; freeShipping?: boolean; message?: string } | null;
  blocked?: boolean;
  lines?: Array<{ productId?: string; name?: string; issue?: string | null }>;
  issues?: Array<{ lineId?: string; code: string; message?: string }>;
}

export interface OrderItemDto {
  id?: string;
  productId?: string | null;
  variantId?: string | null;
  name?: string;
  productName?: string;
  image?: string | ImageDto | null;
  sku?: string | null;
  variantLabel?: string | null;
  unitPrice: number | string;
  quantity: number;
  lineTotal?: number | string;
}

export interface OrderEventDto {
  status: string;
  at?: string;
  createdAt?: string;
  note?: string | null;
}

export interface OrderDto {
  shipment?: ShipmentDto | null;
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus?: string;
  paymentMethod?: string;
  paymentMethodLabel?: string | null;
  shippingMethod?: { id?: string; code?: string; name?: string } | string | null;
  shippingMethodName?: string | null;
  customerId?: string | null;
  items: OrderItemDto[];
  shippingAddress: (Partial<AddressDto> & { fullName: string; phone: string }) | null;
  subtotal: number | string;
  discount?: number | string;
  shipping?: number | string;
  shippingFee?: number | string;
  tax?: number | string | null;
  total: number | string;
  couponCode?: string | null;
  createdAt: string;
  timeline?: OrderEventDto[];
  statusHistory?: OrderEventDto[];
  events?: OrderEventDto[];
  /** Guest orders: opaque token that authorises reading this order's payment status / summary. */
  guestAccessToken?: string | null;
  accessToken?: string | null;
  canCancel?: boolean;
  /** A05 OrderView names */
  cancellable?: boolean;
  isGuest?: boolean;
  statusLabel?: string;
  placedAt?: string;
  customer?: { fullName: string; email?: string | null; phone: string } | null;
  paymentProofs?: Array<{
    id: string;
    purpose: "FULL_PAYMENT" | "DELIVERY_ADVANCE";
    wallet: "BKASH" | "NAGAD" | "ROCKET";
    amount: number | string;
    senderNumber: string;
    receiverNumber: string;
    trxId: string;
    status: "SUBMITTED" | "VERIFIED" | "REJECTED";
    reviewNote?: string | null;
    createdAt: string;
  }>;
}

/** `POST /orders/track` response (masked public view). */
export interface TrackedOrderDto {
  orderNumber: string;
  status: string;
  paymentStatus?: string;
  /** The API sends `placedAt`; `createdAt` is accepted for older responses. */
  placedAt?: string;
  createdAt?: string;
  itemCount?: number;
  total?: number | string;
  customerName?: string;
  items?: OrderItemDto[];
  timeline?: OrderEventDto[];
  statusHistory?: OrderEventDto[];
  events?: OrderEventDto[];
  shipment?: ShipmentDto | null;
}

/** PublicShipmentView (backend/src/modules/courier/domain/shipment-view.ts). */
export interface ShipmentDto {
  courier: string;
  courierName: string;
  trackingId: string;
  sandbox: boolean;
  status: string;
  statusLabel: string;
  updatedAt: string;
  events: { status: string | null; label: string; at: string }[];
}

export interface PaymentInitiationDto {
  provider: string;
  status: string;
  redirectUrl?: string | null;
}

export interface PaymentStatusDto {
  orderNumber?: string;
  /** A05 returns paymentStatus (+ orderStatus); status kept for tolerance. */
  paymentStatus?: string;
  orderStatus?: string;
  status?: string;
  provider?: string;
  paidAt?: string | null;
  amount?: number | string;
}

// ---------- content ----------

export interface SiteContentDto {
  name?: string | null;
  tagline?: string | null;
  supportPhone?: string | null;
  supportEmail?: string | null;
  supportHours?: string | null;
  address?: string | null;
  pickupStoreName?: string | null;
  contact?: { phone?: string | null; email?: string | null; hours?: string | null; supportHours?: string | null; address?: string | null } | null;
  socials?: { facebook?: string | null; instagram?: string | null; youtube?: string | null } | null;
  social?: { facebook?: string | null; instagram?: string | null; youtube?: string | null } | null;
  freeShippingThreshold?: number | string | null;
  stats?: Array<{ value: string; label: string }> | null;
  // Features v2 public settings (A06, engineering/FEATURES_V2.md)
  freeDeliveryThreshold?: number | string | null;
  welcomeOffer?: { enabled?: boolean | null; couponCode?: string | null; headline?: string | null; body?: string | null } | null;
  chat?: { messengerUrl?: string | null; whatsappNumber?: string | null; phone?: string | null } | null;
  deliveryEstimates?: {
    insideDhaka?: { minDays?: number | string | null; maxDays?: number | string | null } | null;
    outsideDhaka?: { minDays?: number | string | null; maxDays?: number | string | null } | null;
  } | null;
  festivalTheme?: string | null;
}
