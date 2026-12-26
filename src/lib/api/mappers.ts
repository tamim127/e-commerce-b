/**
 * The single place where API wire shapes (dto.ts) become frontend domain types (src/types).
 * Pure functions, no I/O, safe on server and client. A record that cannot be mapped safely (no id/slug/name,
 * a non-positive or non-finite price) is dropped and logged instead of breaking the page.
 */
import type { ResolvedLine } from "@/lib/cart";
import type { SessionUser } from "@/types/api";
import type {
  Address,
  Brand,
  Category,
  Customer,
  Order,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductAttribute,
  ProductVariant,
  Review,
  ShipmentInfo,
  ShipmentStatus,
  VariantOptionDefinition,
} from "@/types";
import type {
  AddressDto,
  BrandDto,
  CartDto,
  CartLineDto,
  CategoryDto,
  CheckoutQuoteDto,
  ImageDto,
  OrderDto,
  OrderEventDto,
  OrderItemDto,
  PaymentMethodDto,
  ProductSummaryDto,
  ProfileDto,
  ReviewDto,
  SessionDto,
  SessionUserDto,
  ShipmentDto,
  ShippingMethodDto,
  SiteContentDto,
  SuggestionsDto,
  TrackedOrderDto,
  VariantDto,
  WishlistDto,
} from "./dto";

// ---------- primitives ----------

/** Money and counts arrive as JSON numbers (Taka, max 2 decimals); Prisma Decimals may arrive as strings. */
export function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

const optionalNumber = (value: unknown): number | undefined => {
  if (value === null || value === undefined || value === "") return undefined;
  const n = toNumber(value, Number.NaN);
  return Number.isFinite(n) ? n : undefined;
};

export function imageUrl(image: string | ImageDto | null | undefined): string | undefined {
  if (!image) return undefined;
  const url = typeof image === "string" ? image : image.url;
  return url?.trim() || undefined;
}

const report = (what: string, detail: unknown) => console.warn(`[api-mapper] skipped ${what}:`, detail);

// ---------- catalogue ----------

function mapVariant(dto: VariantDto, fallbackStock: number): ProductVariant | null {
  const base = toNumber(dto.price, Number.NaN);
  const sale = optionalNumber(dto.salePrice);
  const price = sale !== undefined && sale > 0 && sale < base ? sale : base;
  if (!dto.id || !Number.isFinite(price) || price <= 0) return null;
  const listed = optionalNumber(dto.compareAtPrice) ?? (price < base ? base : undefined);
  const listPrice = optionalNumber(dto.listPrice);
  return {
    id: dto.id,
    sku: dto.sku ?? dto.id,
    options: dto.options ?? {},
    price,
    ...(listed !== undefined && listed > price ? { compareAtPrice: listed } : {}),
    ...(listPrice !== undefined && listPrice > price ? { listPrice } : {}),
    stock: Math.max(0, Math.trunc(toNumber(dto.stock, fallbackStock))),
    ...(imageUrl(dto.image) ? { image: imageUrl(dto.image) } : {}),
  };
}

function mapAttributes(list: ProductSummaryDto["attributes"]): ProductAttribute[] {
  return (list ?? [])
    .filter((a) => a && a.key && a.value !== null && a.value !== undefined)
    .map((a) => ({ key: a.key, label: a.label ?? a.key, value: a.value, ...(a.unit ? { unit: a.unit } : {}) }));
}

function mapVariantOptions(list: ProductSummaryDto["variantOptions"]): VariantOptionDefinition[] {
  return (list ?? [])
    .filter((o) => o && o.key && Array.isArray(o.values))
    .map((o) => ({ key: o.key, label: o.label ?? o.key, values: o.values, ...(o.swatches ? { swatches: o.swatches } : {}) }));
}

/** API product (summary or detail) -> Product. Returns null (and logs) when the record is unusable. */
export function mapProduct(dto: ProductSummaryDto): Product | null {
  if (!dto || !dto.id || !dto.slug || !dto.name) {
    report("product without id/slug/name", dto?.id ?? dto);
    return null;
  }
  const base = toNumber(dto.price, Number.NaN);
  const sale = optionalNumber(dto.salePrice);
  const price = sale !== undefined && sale > 0 && sale < base ? sale : base;
  if (!Number.isFinite(price) || price <= 0) {
    report("product with invalid price", dto.slug);
    return null;
  }
  const listed = optionalNumber(dto.compareAtPrice) ?? (price < base ? base : undefined);

  const images = [
    ...(dto.images ?? []).map(imageUrl),
    imageUrl(dto.image),
    imageUrl(dto.thumbnail),
  ].filter((url, index, all): url is string => Boolean(url) && all.indexOf(url) === index);

  const declaredStock = optionalNumber(dto.stock);
  const variants = (dto.variants ?? [])
    .map((v) => mapVariant(v, 0))
    .filter((v): v is ProductVariant => v !== null);
  const stock =
    declaredStock !== undefined
      ? Math.max(0, Math.trunc(declaredStock))
      : variants.length > 0
        ? variants.reduce((sum, v) => sum + v.stock, 0)
        : dto.inStock === false
          ? 0
          : dto.inStock === true
            ? 1
            : 0;

  const status = dto.status?.toUpperCase();
  return {
    id: dto.id,
    name: dto.name,
    slug: dto.slug,
    description: dto.description ?? dto.shortDescription ?? "",
    categoryId: dto.category?.id ?? dto.categoryId ?? "",
    brandId: dto.brand?.id ?? dto.brandId ?? "",
    brandName: dto.brand?.name ?? dto.brandName ?? "",
    ...(dto.category?.name ? { categoryName: dto.category.name } : {}),
    images,
    price,
    ...(listed !== undefined && listed > price ? { compareAtPrice: listed } : {}),
    stock,
    rating: Math.min(5, Math.max(0, toNumber(dto.rating ?? dto.ratingAverage, 0))),
    reviewsCount: Math.max(0, Math.trunc(toNumber(dto.reviewsCount ?? dto.reviewCount, 0))),
    attributes: mapAttributes(dto.attributes),
    variantOptions: mapVariantOptions(dto.variantOptions),
    variants,
    tags: dto.tags ?? [],
    isFeatured: Boolean(dto.isFeatured),
    isActive: dto.isActive ?? (status ? status === "PUBLISHED" || status === "ACTIVE" : true),
    createdAt: dto.publishedAt ?? dto.createdAt ?? new Date(0).toISOString(),
    deliveryDays: Math.max(0, Math.trunc(toNumber(dto.deliveryDays, 0))),
    ...mapSale(dto, price),
  };
}

/** `sale` only when the API says a campaign prices the product AND the price is really below the list price. */
function mapSale(dto: ProductSummaryDto, price: number): { sale?: Product["sale"] } {
  const listPrice = optionalNumber(dto.listPrice);
  const campaign = dto.flashSale;
  if (!campaign?.campaignId || !campaign.endsAt || Number.isNaN(new Date(campaign.endsAt).getTime())) return {};
  if (listPrice === undefined || !(listPrice > price)) return {};
  return { sale: { campaignId: campaign.campaignId, endsAt: campaign.endsAt, listPrice } };
}

export function mapProducts(list: ProductSummaryDto[] | null | undefined): Product[] {
  return (list ?? []).map(mapProduct).filter((p): p is Product => p !== null);
}

function mapCategory(dto: CategoryDto, parentId: string | null, index: number): Category {
  return {
    id: dto.id,
    slug: dto.slug,
    name: dto.name,
    nameEn: dto.nameEn ?? "",
    description: dto.description ?? "",
    image: imageUrl(dto.image) ?? "",
    icon: dto.icon ?? "",
    parentId: dto.parentId ?? parentId,
    filterableAttributes: dto.filterableAttributes ?? [],
    order: toNumber(dto.sortOrder ?? dto.order, index),
  };
}

/** `GET /categories` returns a tree (or a flat list); the storefront works with a flat list + parentId. */
export function flattenCategories(list: CategoryDto[] | null | undefined): Category[] {
  const out: Category[] = [];
  const seen = new Set<string>();
  const walk = (nodes: CategoryDto[], parentId: string | null) => {
    nodes.forEach((node, index) => {
      if (!node || !node.id || !node.slug || !node.name) {
        report("category", node);
        return;
      }
      if (!seen.has(node.id)) {
        seen.add(node.id);
        out.push(mapCategory(node, parentId, index));
      }
      if (node.children?.length) walk(node.children, node.id);
    });
  };
  walk(list ?? [], null);
  return out.sort((a, b) => a.order - b.order);
}

export function mapBrand(dto: BrandDto): Brand {
  return { id: dto.id, slug: dto.slug, name: dto.name, logo: imageUrl(dto.logo) ?? "", isFeatured: Boolean(dto.isFeatured) };
}

export function mapReview(dto: ReviewDto, productId = ""): Review {
  return {
    id: dto.id,
    productId: dto.productId ?? productId,
    authorName: dto.authorName ?? dto.author?.fullName ?? dto.author?.name ?? "গ্রাহক",
    rating: Math.min(5, Math.max(1, Math.round(toNumber(dto.rating, 5)))),
    title: dto.title ?? "",
    comment: dto.body ?? dto.comment ?? "",
    createdAt: dto.createdAt,
    verifiedPurchase: Boolean(dto.verifiedPurchase ?? dto.isVerifiedPurchase),
  };
}

export interface Suggestions {
  products: Array<{ slug: string; name: string; image?: string; price?: number }>;
  categories: Array<{ slug: string; name: string }>;
}

export function mapSuggestions(dto: SuggestionsDto | null | undefined): Suggestions {
  return {
    products: (dto?.products ?? []).slice(0, 5).map((p) => ({
      slug: p.slug,
      name: p.name,
      ...(imageUrl(p.image) ? { image: imageUrl(p.image) } : {}),
      ...(optionalNumber(p.price) !== undefined ? { price: optionalNumber(p.price) } : {}),
    })),
    categories: (dto?.categories ?? []).slice(0, 4).map((c) => ({ slug: c.slug, name: c.name })),
  };
}

/** `GET /products/slugs` may return a bare array or `{ items }` / `{ slugs }`. */
export function mapSlugList(dto: unknown): string[] {
  const list = Array.isArray(dto)
    ? dto
    : dto && typeof dto === "object"
      ? ((dto as { items?: unknown[]; slugs?: unknown[] }).items ?? (dto as { slugs?: unknown[] }).slugs ?? [])
      : [];
  return list
    .map((entry) => (typeof entry === "string" ? entry : entry && typeof entry === "object" ? (entry as { slug?: string }).slug : undefined))
    .filter((slug): slug is string => typeof slug === "string" && slug.length > 0);
}

// ---------- auth / account ----------

export function mapSessionUser(dto: SessionUserDto): SessionUser {
  return {
    id: dto.id,
    fullName: dto.fullName,
    email: dto.email,
    phone: dto.phone ?? "",
    emailVerified: Boolean(dto.emailVerified),
    roles: dto.roles ?? [],
    permissions: dto.permissions ?? [],
    ...(dto.createdAt ? { createdAt: dto.createdAt } : {}),
  };
}

export function mapAddress(dto: AddressDto): Address {
  return {
    id: dto.id,
    label: dto.label ?? "ঠিকানা",
    fullName: dto.fullName,
    phone: dto.phone,
    division: dto.division,
    district: dto.district,
    upazila: dto.upazila,
    addressLine: dto.addressLine,
    isDefault: Boolean(dto.isDefault),
  };
}

export function mapCustomer(user: SessionUser | ProfileDto, addresses: AddressDto[] = []): Customer {
  return {
    id: user.id ?? "",
    fullName: user.fullName,
    email: user.email,
    phone: user.phone ?? "",
    addresses: addresses.map(mapAddress).sort((a, b) => Number(b.isDefault) - Number(a.isDefault)),
    createdAt: user.createdAt ?? "",
  };
}

export interface AccountSession {
  id: string;
  createdAt: string;
  lastUsedAt?: string;
  userAgent?: string;
  current: boolean;
}

export function mapSession(dto: SessionDto): AccountSession {
  return {
    id: dto.id,
    createdAt: dto.createdAt,
    ...(dto.lastSeenAt ?? dto.lastUsedAt ? { lastUsedAt: (dto.lastSeenAt ?? dto.lastUsedAt) as string } : {}),
    ...(dto.userAgent ? { userAgent: dto.userAgent } : {}),
    current: Boolean(dto.current ?? dto.isCurrent),
  };
}

// ---------- orders ----------

const ORDER_STATUS: Record<string, OrderStatus> = {
  PENDING_PAYMENT: "pending",
  PENDING: "pending",
  CONFIRMED: "confirmed",
  PROCESSING: "processing",
  SHIPPED: "shipped",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
  CANCELED: "cancelled",
  RETURNED: "returned",
};

export function mapOrderStatus(status: string | undefined): OrderStatus {
  return ORDER_STATUS[(status ?? "").toUpperCase()] ?? "pending";
}

const PAYMENT_STATUS: Record<string, PaymentStatus> = {
  PENDING: "pending",
  AUTHORIZED: "authorized",
  PAID: "paid",
  FAILED: "failed",
  REFUNDED: "refunded",
  PARTIALLY_REFUNDED: "partially_refunded",
  CANCELLED: "cancelled",
  CANCELED: "cancelled",
};

export function mapPaymentStatus(status: string | undefined): PaymentStatus {
  return PAYMENT_STATUS[(status ?? "").toUpperCase()] ?? "pending";
}

const DEFAULT_NOTES: Record<OrderStatus, string> = {
  pending: "অর্ডার গ্রহণ করা হয়েছে",
  confirmed: "অর্ডার নিশ্চিত করা হয়েছে",
  processing: "অর্ডার প্রস্তুত হচ্ছে",
  shipped: "অর্ডার পাঠানো হয়েছে",
  delivered: "অর্ডার পৌঁছে গেছে",
  cancelled: "অর্ডার বাতিল করা হয়েছে",
  returned: "অর্ডার ফেরত এসেছে",
};

function mapTimeline(dto: { timeline?: OrderEventDto[]; statusHistory?: OrderEventDto[]; events?: OrderEventDto[]; status: string; createdAt: string }): Order["timeline"] {
  const events = dto.timeline ?? dto.statusHistory ?? dto.events ?? [];
  const mapped = events
    .map((e) => {
      const status = mapOrderStatus(e.status);
      return { status, at: e.at ?? e.createdAt ?? dto.createdAt, note: e.note?.trim() || DEFAULT_NOTES[status] };
    })
    .sort((a, b) => a.at.localeCompare(b.at));
  if (mapped.length === 0) {
    const status = mapOrderStatus(dto.status);
    return [{ status, at: dto.createdAt, note: DEFAULT_NOTES[status] }];
  }
  return mapped;
}

function mapOrderItem(dto: OrderItemDto): OrderItem {
  return {
    productId: dto.productId ?? "",
    variantId: dto.variantId ?? null,
    name: dto.name ?? dto.productName ?? "",
    image: imageUrl(dto.image) ?? "",
    unitPrice: toNumber(dto.unitPrice),
    quantity: Math.max(0, Math.trunc(toNumber(dto.quantity))),
    ...(dto.variantLabel ? { variantLabel: dto.variantLabel } : {}),
  };
}

function shippingMethodInfo(dto: OrderDto): { code: string; label?: string } {
  const m = dto.shippingMethod;
  if (!m) return { code: "", ...(dto.shippingMethodName ? { label: dto.shippingMethodName } : {}) };
  if (typeof m === "string") return { code: m, ...(dto.shippingMethodName ? { label: dto.shippingMethodName } : {}) };
  return { code: m.code ?? m.id ?? "", ...(m.name ?? dto.shippingMethodName ? { label: m.name ?? dto.shippingMethodName ?? undefined } : {}) };
}

export function mapOrder(dto: OrderDto): Order {
  const shipping = shippingMethodInfo(dto);
  const address = dto.shippingAddress ?? { fullName: dto.customer?.fullName ?? "", phone: dto.customer?.phone ?? "" };
  const tax = optionalNumber(dto.tax);
  return {
    id: dto.id,
    orderNumber: dto.orderNumber,
    // OrderView has no user id; a non-guest order belongs to the signed-in customer reading it.
    customerId: dto.customerId ?? (dto.isGuest === false ? "me" : ""),
    items: (dto.items ?? []).map(mapOrderItem),
    shippingAddress: {
      id: address.id ?? `addr-${dto.orderNumber}`,
      label: address.label ?? "ডেলিভারি",
      fullName: address.fullName,
      phone: address.phone,
      division: address.division ?? "",
      district: address.district ?? "",
      upazila: address.upazila ?? "",
      addressLine: address.addressLine ?? "",
      isDefault: false,
    },
    paymentMethod: (dto.paymentMethod ?? "").toLowerCase(),
    deliveryMethod: shipping.code.toLowerCase(),
    ...(dto.paymentMethodLabel ? { paymentMethodLabel: dto.paymentMethodLabel } : {}),
    ...(shipping.label ? { deliveryMethodLabel: shipping.label } : {}),
    ...(dto.paymentStatus ? { paymentStatus: mapPaymentStatus(dto.paymentStatus) } : {}),
    ...(tax ? { tax } : {}),
    ...((dto.canCancel ?? dto.cancellable) !== undefined ? { canCancel: Boolean(dto.canCancel ?? dto.cancellable) } : {}),
    status: mapOrderStatus(dto.status),
    subtotal: toNumber(dto.subtotal),
    discount: toNumber(dto.discount),
    deliveryCharge: toNumber(dto.shipping ?? dto.shippingFee),
    total: toNumber(dto.total),
    ...(dto.couponCode ? { couponCode: dto.couponCode } : {}),
    createdAt: dto.placedAt ?? dto.createdAt,
    timeline: mapTimeline(dto),
    ...(dto.shipment !== undefined ? { shipment: mapShipment(dto.shipment) } : {}),
    ...(Array.isArray(dto.paymentProofs)
      ? { paymentProofs: dto.paymentProofs.map((p) => ({ ...p, amount: toNumber(p.amount), reviewNote: p.reviewNote ?? null })) }
      : {}),
  };
}

const SHIPMENT_STATUSES: readonly ShipmentStatus[] = [
  "CREATED",
  "PICKUP_PENDING",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "HOLD",
  "DELIVERED",
  "PARTIALLY_DELIVERED",
  "RETURNING",
  "RETURNED",
  "CANCELLED",
  "UNKNOWN",
];
const shipmentStatus = (s: string | null | undefined): ShipmentStatus =>
  (SHIPMENT_STATUSES as readonly string[]).includes(s ?? "") ? (s as ShipmentStatus) : "UNKNOWN";

export function mapShipment(dto: ShipmentDto | null | undefined): ShipmentInfo | null {
  if (!dto) return null;
  return {
    courier: dto.courier,
    courierName: dto.courierName,
    trackingId: dto.trackingId,
    sandbox: Boolean(dto.sandbox),
    status: shipmentStatus(dto.status),
    statusLabel: dto.statusLabel,
    updatedAt: dto.updatedAt,
    events: (dto.events ?? []).map((e) => ({ status: e.status ? shipmentStatus(e.status) : null, label: e.label, at: e.at })),
  };
}

/** The public tracking view has no address or customer data; the UI only reads number, date, items, total, status, timeline. */
export function mapTrackedOrder(dto: TrackedOrderDto): Order {
  const placed = dto.placedAt ?? dto.createdAt ?? "";
  const items = (dto.items ?? []).map(mapOrderItem);
  const count = items.length > 0 ? undefined : Math.max(0, Math.trunc(toNumber(dto.itemCount)));
  return {
    id: dto.orderNumber,
    orderNumber: dto.orderNumber,
    customerId: "",
    // Without line items the count is carried as one synthetic line, so orderItemCount() stays correct.
    items: count ? [{ productId: "", variantId: null, name: "", image: "", unitPrice: 0, quantity: count }] : items,
    shippingAddress: { id: "", label: "", fullName: dto.customerName ?? "", phone: "", division: "", district: "", upazila: "", addressLine: "", isDefault: false },
    paymentMethod: "",
    deliveryMethod: "",
    ...(dto.paymentStatus ? { paymentStatus: mapPaymentStatus(dto.paymentStatus) } : {}),
    status: mapOrderStatus(dto.status),
    subtotal: toNumber(dto.total),
    discount: 0,
    deliveryCharge: 0,
    total: toNumber(dto.total),
    createdAt: placed,
    timeline: mapTimeline({ ...dto, createdAt: placed }),
    ...(dto.shipment !== undefined ? { shipment: mapShipment(dto.shipment) } : {}),
  };
}

// ---------- cart ----------

const CART_ISSUES: Record<string, string> = {
  OUT_OF_STOCK: "এই পণ্যটি এখন স্টকে নেই। সরিয়ে ফেলুন বা পরে কিনুন।",
  INSUFFICIENT_STOCK: "চাহিদা অনুযায়ী স্টক নেই, পরিমাণ সমন্বয় করা হয়েছে।",
  QUANTITY_REDUCED: "চাহিদা অনুযায়ী স্টক নেই, পরিমাণ সমন্বয় করা হয়েছে।",
  VARIANT_REQUIRED: "এই পণ্যের অপশন (সাইজ/রং) বেছে নিন: পণ্যটি সরিয়ে আবার যোগ করুন।",
  PRICE_CHANGED: "পণ্যটির দাম পরিবর্তন হয়েছে। নতুন দাম দেখানো হচ্ছে।",
  UNAVAILABLE: "পণ্যটি এখন বিক্রির জন্য উপলব্ধ নয়।",
  PRODUCT_UNAVAILABLE: "পণ্যটি এখন বিক্রির জন্য উপলব্ধ নয়।",
};

export function cartIssueMessage(issue: CartLineDto["issue"]): string | undefined {
  if (!issue) return undefined;
  if (typeof issue === "string") return CART_ISSUES[issue.toUpperCase()] ?? issue;
  return issue.message || CART_ISSUES[issue.code?.toUpperCase()] || undefined;
}

/** A server cart line shaped like the frontend's ResolvedLine, plus the server's line id and any availability issue. */
export interface ServerCartLine extends ResolvedLine {
  serverId: string;
  issue?: string;
  issueCode?: string;
}

export interface ServerCart {
  lines: ServerCartLine[];
  subtotal: number;
  discount: number;
  couponCode: string | null;
  couponDescription?: string;
  couponFreeShipping: boolean;
  couponError?: string;
  itemCount: number;
  /** Checkout is blocked while true (server flag, or any line with an issue). */
  hasIssues: boolean;
}

/** Same id scheme as stores/cart-store makeLineId (kept in sync by a test). */
export const lineIdFor = (productId: string, variantId: string | null | undefined) => `${productId}::${variantId ?? "base"}`;

export function mapCartLine(dto: CartLineDto): ServerCartLine | null {
  const product = mapProduct(dto.product);
  if (!product) return null;
  const variant = dto.variant ? mapVariant(dto.variant, 0) ?? undefined : undefined;
  const variantId = dto.variantId ?? dto.variant?.id ?? null;
  const requested = Math.max(0, Math.trunc(toNumber(dto.quantity)));
  const availableQty =
    typeof dto.availableQuantity === "number"
      ? Math.max(0, Math.trunc(dto.availableQuantity))
      : typeof dto.available === "number"
        ? Math.max(0, Math.trunc(dto.available))
        : dto.available
          ? requested
          : 0;
  const quantity = Math.min(requested, availableQty);
  const stock = variant ? variant.stock : typeof dto.available === "number" ? availableQty : product.stock || availableQty;
  const unitPrice = toNumber(dto.unitPrice);
  const optionLabel = variant
    ? Object.entries(variant.options)
        .map(([key, value]) => `${product.variantOptions.find((o) => o.key === key)?.label ?? key}: ${value}`)
        .join(" · ")
    : "";
  const issueCode = typeof dto.issue === "string" ? dto.issue : dto.issue?.code;
  const compareAt = optionalNumber(dto.compareAtPrice) ?? variant?.compareAtPrice ?? product.compareAtPrice;
  // Sale campaign: the line's own list price (variant price before the sale), as on the product page. Inlined rather than
  // imported from lib/cart (lineSale), which would close an import cycle through the cart store.
  const listPrice = optionalNumber(dto.listPrice) ?? (variant ? variant.listPrice : product.sale?.listPrice);
  const sale = product.sale && listPrice !== undefined && listPrice > unitPrice ? { listPrice, endsAt: product.sale.endsAt } : undefined;
  return {
    lineId: lineIdFor(dto.productId ?? product.id, variantId),
    serverId: dto.id,
    product,
    variant,
    quantity,
    requested,
    stock: quantity === 0 ? 0 : Math.max(stock, quantity),
    unitPrice,
    ...(compareAt !== undefined && compareAt > unitPrice ? { compareAtPrice: compareAt } : {}),
    ...(sale ? { sale } : {}),
    lineTotal: quantity === requested ? toNumber(dto.lineTotal, unitPrice * quantity) : unitPrice * quantity,
    optionLabel,
    ...((dto.issueMessage || cartIssueMessage(dto.issue)) ? { issue: (dto.issueMessage || cartIssueMessage(dto.issue)) as string } : {}),
    ...(issueCode ? { issueCode: issueCode.toUpperCase() } : {}),
  };
}

export function mapCart(dto: CartDto | null | undefined): ServerCart {
  if (!dto) return { lines: [], subtotal: 0, discount: 0, couponCode: null, couponFreeShipping: false, itemCount: 0, hasIssues: false };
  const coupon = typeof dto.coupon === "string" ? { code: dto.coupon } : dto.coupon ?? null;
  const lines = (dto.lines ?? []).map(mapCartLine).filter((l): l is ServerCartLine => l !== null);
  return {
    lines,
    subtotal: toNumber(dto.subtotal),
    discount: toNumber(dto.discount),
    couponCode: coupon?.code ?? null,
    ...(coupon && "description" in coupon && coupon.description ? { couponDescription: coupon.description } : {}),
    couponFreeShipping: Boolean(coupon && "freeShipping" in coupon && coupon.freeShipping) || (coupon && "type" in coupon ? String(coupon.type).toUpperCase().includes("SHIPPING") || String(coupon.type).toUpperCase() === "DELIVERY" : false),
    ...(dto.couponError ? { couponError: dto.couponError } : {}),
    itemCount: Math.max(0, Math.trunc(toNumber(dto.itemCount, lines.reduce((s, l) => s + l.quantity, 0)))),
    hasIssues: Boolean(dto.hasIssues) || lines.some((l) => l.issueCode),
  };
}

export function mapWishlist(dto: WishlistDto | null | undefined): { productIds: string[]; products: Product[] } {
  const items = Array.isArray(dto) ? dto : dto?.items ?? [];
  const sorted = [...items].sort((a, b) => (b.addedAt ?? b.createdAt ?? "").localeCompare(a.addedAt ?? a.createdAt ?? ""));
  return {
    productIds: sorted.map((i) => i.productId ?? i.product?.id).filter((id): id is string => Boolean(id)),
    products: mapProducts(sorted.map((i) => i.product).filter((p): p is ProductSummaryDto => Boolean(p))),
  };
}

// ---------- checkout ----------

export interface ShippingOption {
  value: string;
  label: string;
  description: string;
  fee?: number;
}

export function mapShippingMethod(dto: ShippingMethodDto): ShippingOption {
  // The quote is authoritative; this is the list fee shown next to each option until the quote arrives.
  const fee = optionalNumber(dto.fee ?? dto.price ?? dto.baseRate);
  return {
    value: dto.id,
    label: dto.name,
    description: [dto.description, dto.estimate].filter(Boolean).join(" · "),
    ...(fee !== undefined ? { fee } : {}),
  };
}

export interface PaymentOption {
  value: string;
  label: string;
  description: string;
  /** Manual wallet: the store's number the customer sends money to. */
  manual?: { receiver: string };
  /** Cash on delivery with the delivery charge paid in advance by one of these wallets. */
  advance?: { wallets: Array<{ method: string; name: string; receiver: string }> };
}

export function mapPaymentMethods(list: PaymentMethodDto[] | { items: PaymentMethodDto[] } | null | undefined): PaymentOption[] {
  const items = Array.isArray(list) ? list : list?.items ?? [];
  return items
    .filter((m) => m.enabled !== false && Boolean(m.method ?? m.code))
    .map((m) => {
      const value = (m.method ?? m.code) as string;
      return {
        value,
        label: m.label ?? m.name ?? value,
        description:
          m.description ??
          (m.simulated
            ? "স্যান্ডবক্স পরীক্ষা — কোনো প্রকৃত লেনদেন হয় না"
            : value === "cod"
              ? "পণ্য হাতে পেয়ে টাকা পরিশোধ করুন"
              : m.manual
                ? "Send Money করে TrxID দিন"
                : "নিরাপদ পেমেন্ট পেজে পরিশোধ করুন"),
        ...(m.manual?.receiver ? { manual: { receiver: m.manual.receiver } } : {}),
        ...(m.advance?.wallets?.length ? { advance: { wallets: m.advance.wallets.map((w) => ({ method: w.method, name: w.name, receiver: w.receiver })) } } : {}),
      };
    });
}

export interface CheckoutQuote {
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  couponCode?: string;
  couponError?: string;
  issues: string[];
  /** The API will refuse an order for this cart (empty cart or a line issue). */
  blocked: boolean;
}

export function mapQuote(dto: CheckoutQuoteDto): CheckoutQuote {
  return {
    subtotal: toNumber(dto.subtotal),
    discount: toNumber(dto.discount),
    shipping: toNumber(dto.shipping ?? dto.shippingFee),
    tax: toNumber(dto.tax),
    total: toNumber(dto.total),
    ...((dto.couponCode ?? (dto.coupon?.applied !== false ? dto.coupon?.code : undefined)) ? { couponCode: (dto.couponCode ?? dto.coupon?.code) as string } : {}),
    ...((dto.couponError ?? (dto.coupon && dto.coupon.applied === false ? dto.coupon.message : undefined)) ? { couponError: (dto.couponError ?? dto.coupon?.message) as string } : {}),
    issues: [
      ...(dto.issues ?? []).map((i) => i.message ?? CART_ISSUES[i.code?.toUpperCase()] ?? i.code),
      ...(dto.lines ?? []).filter((l) => l.issue).map((l) => `${l.name ? `${l.name}: ` : ""}${CART_ISSUES[String(l.issue).toUpperCase()] ?? l.issue}`),
    ],
    blocked: Boolean(dto.blocked),
  };
}

// ---------- content ----------

export type FestivalTheme = "none" | "eid" | "boishakh" | "victory" | "winter";
export const FESTIVAL_THEMES: readonly FestivalTheme[] = ["none", "eid", "boishakh", "victory", "winter"];

export interface DeliveryWindow {
  minDays: number;
  maxDays: number;
}

/** Features v2 public settings (GET /content/site). A value the API does not send means "off". */
export interface SiteFeatures {
  /** Taka; null = no free-delivery bar. */
  freeDeliveryThreshold: number | null;
  welcomeOffer: { enabled: boolean; couponCode: string | null; headline: string; body: string };
  /** Each null = that chat button is hidden. */
  chat: { messengerUrl: string | null; whatsappNumber: string | null; phone: string | null };
  deliveryEstimates: { insideDhaka: DeliveryWindow; outsideDhaka: DeliveryWindow };
  festivalTheme: FestivalTheme;
}

export const DEFAULT_DELIVERY_ESTIMATES: SiteFeatures["deliveryEstimates"] = { insideDhaka: { minDays: 1, maxDays: 2 }, outsideDhaka: { minDays: 3, maxDays: 5 } };

export interface SiteContent extends SiteFeatures {
  supportPhone: string;
  supportEmail: string;
  supportHours: string;
  address: string;
  pickupStoreName: string;
  socials: { facebook: string; instagram: string; youtube: string };
  stats: Array<{ value: string; label: string }>;
}

const httpsUrl = (v: string | null | undefined): string | null => {
  const t = v?.trim();
  if (!t) return null;
  try {
    return new URL(t).protocol === "https:" ? t : null;
  } catch {
    return null;
  }
};

function mapWindow(dto: { minDays?: number | string | null; maxDays?: number | string | null } | null | undefined, fallback: DeliveryWindow): DeliveryWindow {
  const min = Math.trunc(toNumber(dto?.minDays, Number.NaN));
  const max = Math.trunc(toNumber(dto?.maxDays, Number.NaN));
  return Number.isFinite(min) && Number.isFinite(max) && min >= 0 && max >= min ? { minDays: min, maxDays: max } : fallback;
}

export function mapSiteFeatures(dto: SiteContentDto | null | undefined): SiteFeatures {
  const threshold = optionalNumber(dto?.freeDeliveryThreshold);
  const offer = dto?.welcomeOffer;
  const couponCode = offer?.couponCode?.trim().toUpperCase() || null;
  const whatsapp = dto?.chat?.whatsappNumber?.replace(/[^\d]/g, "") || null;
  const phone = dto?.chat?.phone?.trim() || null;
  const theme = (dto?.festivalTheme ?? "none") as FestivalTheme;
  return {
    freeDeliveryThreshold: threshold !== undefined && threshold > 0 ? threshold : null,
    // Shown only when the owner enabled it AND named a coupon (the server enforces the coupon itself).
    welcomeOffer: { enabled: Boolean(offer?.enabled) && couponCode !== null, couponCode, headline: offer?.headline?.trim() ?? "", body: offer?.body?.trim() ?? "" },
    chat: { messengerUrl: httpsUrl(dto?.chat?.messengerUrl), whatsappNumber: whatsapp && whatsapp.length >= 10 ? whatsapp : null, phone },
    deliveryEstimates: {
      insideDhaka: mapWindow(dto?.deliveryEstimates?.insideDhaka, DEFAULT_DELIVERY_ESTIMATES.insideDhaka),
      outsideDhaka: mapWindow(dto?.deliveryEstimates?.outsideDhaka, DEFAULT_DELIVERY_ESTIMATES.outsideDhaka),
    },
    festivalTheme: FESTIVAL_THEMES.includes(theme) ? theme : "none",
  };
}

export function mapSiteContent(dto: SiteContentDto | null | undefined): SiteContent {
  const socials = dto?.socials ?? dto?.social ?? {};
  const clean = (v: string | null | undefined) => v?.trim() ?? "";
  return {
    supportPhone: clean(dto?.supportPhone ?? dto?.contact?.phone),
    supportEmail: clean(dto?.supportEmail ?? dto?.contact?.email),
    supportHours: clean(dto?.supportHours ?? dto?.contact?.supportHours ?? dto?.contact?.hours),
    address: clean(dto?.address ?? dto?.contact?.address),
    pickupStoreName: clean(dto?.pickupStoreName),
    socials: { facebook: clean(socials?.facebook), instagram: clean(socials?.instagram), youtube: clean(socials?.youtube) },
    stats: (dto?.stats ?? []).filter((s) => s && s.value && s.label),
    ...mapSiteFeatures(dto),
  };
}
