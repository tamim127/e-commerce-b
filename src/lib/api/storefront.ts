/**
 * Customer-facing API calls (production mode), used by services/stores in the browser.
 * Each function maps the wire shape to frontend types (mappers.ts) and lets ApiError propagate,
 * so forms can show `message` and map `fieldErrors`.
 */
import type { Address, Order, Product, Review } from "@/types";
import type { ContactRequest, LoginRequest, RegisterRequest, SessionUser } from "@/types/api";
import { apiFetch } from "./client";
import type {
  AddressDto,
  CartDto,
  CheckoutQuoteDto,
  OrderDto,
  PageDto,
  PaymentInitiationDto,
  PaymentMethodDto,
  PaymentStatusDto,
  ProfileDto,
  QuoteAddressDto,
  ReviewDto,
  SessionDto,
  SessionUserDto,
  ShippingMethodDto,
  TrackedOrderDto,
  WishlistDto,
} from "./dto";
import {
  mapAddress,
  mapCart,
  mapOrder,
  mapPaymentMethods,
  mapPaymentStatus,
  mapQuote,
  mapReview,
  mapSession,
  mapSessionUser,
  mapShippingMethod,
  mapTrackedOrder,
  mapWishlist,
  type AccountSession,
  type CheckoutQuote,
  type PaymentOption,
  type ServerCart,
  type ShippingOption,
} from "./mappers";

type Signal = { signal?: AbortSignal };

// ---------- auth ----------

export const authApi = {
  async login(input: LoginRequest): Promise<SessionUser> {
    return mapSessionUser(await apiFetch<SessionUserDto>("/auth/login", { method: "POST", json: input }));
  },
  async register(input: RegisterRequest): Promise<SessionUser> {
    return mapSessionUser(await apiFetch<SessionUserDto>("/auth/register", { method: "POST", json: input }));
  },
  async logout(): Promise<void> {
    await apiFetch<void>("/auth/logout", { method: "POST" });
  },
  /** null when there is no valid session (401). */
  async me(opts: Signal = {}): Promise<SessionUser | null> {
    try {
      return mapSessionUser(await apiFetch<SessionUserDto>("/auth/me", { signal: opts.signal }));
    } catch (error) {
      if (error && typeof error === "object" && "status" in error && (error as { status: number }).status === 401) return null;
      throw error;
    }
  },
  async verifyEmail(token: string): Promise<void> {
    await apiFetch<void>("/auth/verify-email", { method: "POST", json: { token } });
  },
  async resendVerification(): Promise<void> {
    await apiFetch<void>("/auth/verify-email/resend", { method: "POST" });
  },
  async requestPasswordReset(email: string): Promise<void> {
    await apiFetch<void>("/auth/password-reset", { method: "POST", json: { email } });
  },
  async confirmPasswordReset(token: string, password: string): Promise<void> {
    await apiFetch<void>("/auth/password-reset/confirm", { method: "POST", json: { token, password } });
  },
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await apiFetch<void>("/auth/change-password", { method: "POST", json: { currentPassword, newPassword } });
  },
  async sessions(): Promise<AccountSession[]> {
    const data = await apiFetch<SessionDto[] | { items: SessionDto[] }>("/auth/sessions");
    return (Array.isArray(data) ? data : data?.items ?? []).map(mapSession);
  },
  async revokeSession(id: string): Promise<void> {
    await apiFetch<void>(`/auth/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
};

// ---------- profile / addresses ----------

export type AddressPayload = Omit<Address, "id" | "isDefault"> & { isDefault?: boolean };

export const accountApi = {
  async profile(): Promise<ProfileDto> {
    return apiFetch<ProfileDto>("/me/profile");
  },
  async updateProfile(input: { fullName?: string; email?: string; phone?: string; currentPassword?: string }): Promise<ProfileDto> {
    return apiFetch<ProfileDto>("/me/profile", { method: "PATCH", json: input });
  },
  async addresses(): Promise<AddressDto[]> {
    const data = await apiFetch<AddressDto[] | { items: AddressDto[] }>("/me/addresses");
    return Array.isArray(data) ? data : data?.items ?? [];
  },
  async createAddress(input: AddressPayload): Promise<Address> {
    return mapAddress(await apiFetch<AddressDto>("/me/addresses", { method: "POST", json: input }));
  },
  async updateAddress(id: string, input: Partial<AddressPayload>): Promise<Address> {
    return mapAddress(await apiFetch<AddressDto>(`/me/addresses/${encodeURIComponent(id)}`, { method: "PATCH", json: input }));
  },
  async deleteAddress(id: string): Promise<void> {
    await apiFetch<void>(`/me/addresses/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
  async setDefaultAddress(id: string): Promise<void> {
    await apiFetch<unknown>(`/me/addresses/${encodeURIComponent(id)}/default`, { method: "POST" });
  },
};

// ---------- orders ----------

export const ordersApi = {
  async list(opts: Signal & { page?: number; pageSize?: number } = {}): Promise<{ orders: Order[]; total: number }> {
    const data = await apiFetch<PageDto<OrderDto> | OrderDto[]>("/me/orders", {
      query: { page: opts.page ?? 1, pageSize: opts.pageSize ?? 50 },
      signal: opts.signal,
    });
    const items = Array.isArray(data) ? data : data?.items ?? [];
    return { orders: items.map(mapOrder), total: Array.isArray(data) ? items.length : data?.total ?? items.length };
  },
  /** null when the order does not exist or is not this customer's (404). */
  async get(orderNumber: string, opts: Signal = {}): Promise<Order | null> {
    try {
      return mapOrder(await apiFetch<OrderDto>(`/me/orders/${encodeURIComponent(orderNumber)}`, { signal: opts.signal }));
    } catch (error) {
      if (error && typeof error === "object" && "status" in error && (error as { status: number }).status === 404) return null;
      throw error;
    }
  },
  async cancel(orderNumber: string): Promise<Order> {
    return mapOrder(await apiFetch<OrderDto>(`/me/orders/${encodeURIComponent(orderNumber)}/cancel`, { method: "POST" }));
  },
  /** Public tracking (number + phone). null = no match (same answer for a wrong number or phone). */
  async track(orderNumber: string, phone: string): Promise<Order | null> {
    try {
      return mapTrackedOrder(await apiFetch<TrackedOrderDto>("/orders/track", { method: "POST", json: { orderNumber, phone } }));
    } catch (error) {
      if (error && typeof error === "object" && "status" in error && (error as { status: number }).status === 404) return null;
      throw error;
    }
  },
  /** Guest order summary, authorised by the access token returned when the order was placed. */
  async getGuest(orderNumber: string, token: string, opts: Signal = {}): Promise<Order | null> {
    try {
      return mapOrder(
        await apiFetch<OrderDto>(`/orders/${encodeURIComponent(orderNumber)}`, { headers: { "x-order-token": token }, signal: opts.signal }),
      );
    } catch (error) {
      if (error && typeof error === "object" && "status" in error && [401, 403, 404].includes((error as { status: number }).status)) return null;
      throw error;
    }
  },
};

// ---------- cart / wishlist ----------

export const cartApi = {
  async get(opts: Signal = {}): Promise<ServerCart> {
    return mapCart(await apiFetch<CartDto>("/cart", { signal: opts.signal }));
  },
  async add(productId: string, variantId: string | null, quantity: number): Promise<ServerCart> {
    return mapCart(await apiFetch<CartDto>("/cart/items", { method: "POST", json: { productId, ...(variantId ? { variantId } : {}), quantity } }));
  },
  async setQuantity(itemId: string, quantity: number): Promise<ServerCart> {
    return mapCart(await apiFetch<CartDto>(`/cart/items/${encodeURIComponent(itemId)}`, { method: "PATCH", json: { quantity } }));
  },
  async remove(itemId: string): Promise<ServerCart> {
    return mapCart(await apiFetch<CartDto | undefined>(`/cart/items/${encodeURIComponent(itemId)}`, { method: "DELETE" }) ?? (await apiFetch<CartDto>("/cart")));
  },
  async clear(): Promise<ServerCart> {
    await apiFetch<unknown>("/cart", { method: "DELETE" });
    return mapCart(null);
  },
  async merge(): Promise<ServerCart> {
    return mapCart(await apiFetch<CartDto>("/cart/merge", { method: "POST" }));
  },
  async applyCoupon(code: string): Promise<ServerCart> {
    return mapCart(await apiFetch<CartDto>("/cart/coupon", { method: "POST", json: { code } }));
  },
  async removeCoupon(): Promise<ServerCart> {
    return mapCart(await apiFetch<CartDto | undefined>("/cart/coupon", { method: "DELETE" }) ?? (await apiFetch<CartDto>("/cart")));
  },
};

export const wishlistApi = {
  async get(): Promise<{ productIds: string[]; products: Product[] }> {
    return mapWishlist(await apiFetch<WishlistDto>("/me/wishlist"));
  },
  async add(productId: string): Promise<void> {
    await apiFetch<unknown>(`/me/wishlist/${encodeURIComponent(productId)}`, { method: "PUT" });
  },
  async remove(productId: string): Promise<void> {
    await apiFetch<unknown>(`/me/wishlist/${encodeURIComponent(productId)}`, { method: "DELETE" });
  },
};

// ---------- checkout / payments ----------

export interface CreateOrderPayload {
  customer: { fullName: string; phone: string; email?: string };
  shippingAddress: QuoteAddressDto & { fullName: string; phone: string; addressLine: string };
  shippingMethodId: string;
  paymentMethod: string;
  couponCode?: string;
  note?: string;
  /** Total the customer saw; the API answers 422 PRICE_CHANGED when its own total differs. */
  expectedTotal?: number;
  /** "I sent the money": required for a bKash / Nagad / Rocket order and for the cash-on-delivery delivery advance. */
  proof?: { wallet?: string; senderNumber: string; trxId: string };
}

export interface PlacedOrder {
  order: Order;
  /** Guest access token (only returned for guest orders). */
  accessToken?: string;
}

export const checkoutApi = {
  async shippingMethods(): Promise<ShippingOption[]> {
    const data = await apiFetch<ShippingMethodDto[] | { items: ShippingMethodDto[] }>("/shipping/methods");
    return (Array.isArray(data) ? data : data?.items ?? []).map(mapShippingMethod);
  },
  async paymentMethods(): Promise<PaymentOption[]> {
    return mapPaymentMethods(await apiFetch<PaymentMethodDto[] | { items: PaymentMethodDto[] }>("/payments/methods"));
  },
  async quote(input: { shippingAddress: Pick<QuoteAddressDto, "division" | "district">; shippingMethodId: string; couponCode?: string }, opts: Signal = {}): Promise<CheckoutQuote> {
    return mapQuote(await apiFetch<CheckoutQuoteDto>("/checkout/quote", { method: "POST", json: input, signal: opts.signal }));
  },
  /** The key must be generated once per checkout attempt and reused on retries of the same attempt. */
  async placeOrder(payload: CreateOrderPayload, idempotencyKey: string): Promise<PlacedOrder> {
    const dto = await apiFetch<OrderDto>("/orders", { method: "POST", json: payload, idempotencyKey, timeoutMs: 30_000 });
    const token = dto.guestAccessToken ?? dto.accessToken ?? undefined;
    return { order: mapOrder(dto), ...(token ? { accessToken: token } : {}) };
  },
  /** A new send-money proof after staff rejected the first one. Returns the updated order. */
  async submitProof(orderNumber: string, proof: { wallet?: string; senderNumber: string; trxId: string }, accessToken?: string): Promise<Order> {
    const dto = await apiFetch<OrderDto>("/payments/proof", {
      method: "POST",
      json: { orderNumber, ...proof },
      ...(accessToken ? { headers: { "x-order-token": accessToken } } : {}),
    });
    return mapOrder(dto);
  },
  async initiatePayment(orderNumber: string, idempotencyKey: string, accessToken?: string): Promise<PaymentInitiationDto> {
    return apiFetch<PaymentInitiationDto>("/payments/initiate", {
      method: "POST",
      json: { orderNumber },
      idempotencyKey,
      ...(accessToken ? { headers: { "x-order-token": accessToken } } : {}),
    });
  },
  async paymentStatus(orderNumber: string, accessToken?: string, opts: Signal = {}) {
    const dto = await apiFetch<PaymentStatusDto>(`/orders/${encodeURIComponent(orderNumber)}/payment-status`, {
      ...(accessToken ? { headers: { "x-order-token": accessToken } } : {}),
      signal: opts.signal,
    });
    return { status: mapPaymentStatus(dto.paymentStatus ?? dto.status), provider: dto.provider };
  },
};

// ---------- contact / newsletter / reviews ----------

export const communicationApi = {
  async contact(input: ContactRequest): Promise<void> {
    await apiFetch<unknown>("/contact", { method: "POST", json: { ...input, phone: input.phone || undefined } });
  },
  async newsletter(email: string): Promise<void> {
    await apiFetch<unknown>("/newsletter", { method: "POST", json: { email, source: "storefront" } });
  },
};

export const reviewsApi = {
  async create(slug: string, input: { rating: number; title?: string; body: string }): Promise<Review> {
    const { body, ...rest } = input;
    return mapReview(await apiFetch<ReviewDto>(`/products/${encodeURIComponent(slug)}/reviews`, { method: "POST", json: { ...rest, comment: body } }));
  },
  /** GET /products/:slug/reviews/eligibility: only verified buyers may review (reason e.g. NOT_PURCHASED, ALREADY_REVIEWED). */
  async eligibility(slug: string, opts: Signal = {}): Promise<{ eligible: boolean; reason?: string }> {
    const data = await apiFetch<{ eligible: boolean; reason?: string | null }>(`/products/${encodeURIComponent(slug)}/reviews/eligibility`, { signal: opts.signal });
    return { eligible: Boolean(data?.eligible), ...(data?.reason ? { reason: data.reason } : {}) };
  },
};


export const newsletterApi = {
  /** GET /newsletter/confirm?token= (double opt-in link from the confirmation email). */
  async confirm(token: string): Promise<{ email?: string }> {
    return apiFetch<{ status: string; email?: string }>("/newsletter/confirm", { query: { token } });
  },
};
