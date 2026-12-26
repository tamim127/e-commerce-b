/*
 * Frontend contract for every operation that needs a backend.
 *
 * Demo mode: these resolve locally (after a short delay) and the UI labels the result as a demo.
 * Production mode: they call the NestJS API (src/lib/api/storefront.ts). API errors propagate as ApiError
 * (Bengali `message`, optional `fieldErrors`); an API that is not configured or not reachable surfaces as
 * BackendUnavailableError. Nothing is ever faked in production.
 */
import { IS_DEMO } from "@/config/app-mode";
import { buildOrder, checkoutTotals } from "@/lib/checkout";
import { SITE_CONFIG } from "@/config/site";
import { authApi, communicationApi, ordersApi } from "@/lib/api/storefront";
import { isAbortError } from "@/lib/api/client";
import { useOrdersStore } from "@/stores/orders-store";
import {
  ApiError,
  type ContactRequest,
  type CreateOrderRequest,
  type CreateOrderResponse,
  type LoginRequest,
  type NewsletterRequest,
  type PasswordResetRequest,
  type RegisterRequest,
  type SessionUser,
  type TrackOrderRequest,
  type TrackOrderResponse,
} from "@/types/api";

export { ApiError, type SessionUser };

export class BackendUnavailableError extends Error {
  constructor(message = "backend-unavailable") {
    super(message);
    this.name = "BackendUnavailableError";
  }
}

export const BACKEND_UNAVAILABLE_MESSAGE = "এই সেবাটি এখনো চালু হয়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন বা সরাসরি আমাদের সাথে যোগাযোগ করুন।";
export const GENERIC_ERROR_MESSAGE = "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।";

export const OFFLINE_MESSAGE = "ইন্টারনেট সংযোগ নেই। সংযোগ ফিরে এলে আবার চেষ্টা করুন।";
export const RATE_LIMITED_MESSAGE = "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।";

export function errorMessage(error: unknown): string {
  // `=== false`: Node exposes a navigator without onLine, which must not read as "offline".
  if (typeof navigator !== "undefined" && navigator.onLine === false) return OFFLINE_MESSAGE;
  if (error instanceof ApiError) {
    if (error.code === "BACKEND_NOT_CONFIGURED") return BACKEND_UNAVAILABLE_MESSAGE;
    if (error.status === 429 && !error.message) return RATE_LIMITED_MESSAGE;
    return error.message || GENERIC_ERROR_MESSAGE;
  }
  return error instanceof BackendUnavailableError ? BACKEND_UNAVAILABLE_MESSAGE : GENERIC_ERROR_MESSAGE;
}

/**
 * Production call wrapper: "API not configured" (server) and network failures (fetch TypeError, gateway 502-504
 * from the Next rewrite) become BackendUnavailableError; every other ApiError propagates unchanged.
 */
export async function callApi<T>(task: () => Promise<T>): Promise<T> {
  try {
    return await task();
  } catch (error) {
    if (isAbortError(error)) throw error;
    if (error instanceof ApiError) {
      if (error.code === "BACKEND_NOT_CONFIGURED" || error.status === 502 || (error.status === 503 && error.code === "HTTP_ERROR") || error.status === 504) {
        throw new BackendUnavailableError(error.code);
      }
      throw error;
    }
    if (error instanceof TypeError) throw new BackendUnavailableError(error.message);
    throw error;
  }
}

const demoDelay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** POST /auth/login. Demo: accepts any well-formed credentials locally; the password is never stored. */
export async function loginRequest(input: LoginRequest): Promise<SessionUser> {
  if (!IS_DEMO) return callApi(() => authApi.login(input));
  await demoDelay(700);
  return { fullName: input.email.split("@")[0].replace(/[._-]+/g, " "), email: input.email };
}

/** POST /auth/register. Demo: no account is created anywhere. */
export async function registerRequest(input: RegisterRequest): Promise<SessionUser> {
  if (!IS_DEMO) return callApi(() => authApi.register(input));
  await demoDelay(800);
  return { fullName: input.fullName, email: input.email };
}

/** POST /auth/password-reset (always 202 on the API: no account enumeration). Demo: no email is sent. */
export async function passwordResetRequest(input: PasswordResetRequest): Promise<void> {
  if (!IS_DEMO) return callApi(() => authApi.requestPasswordReset(input.email));
  await demoDelay(700);
}

/** POST /contact. Demo: nothing is delivered. */
export async function contactRequest(input: ContactRequest): Promise<void> {
  if (!IS_DEMO) return callApi(() => communicationApi.contact(input));
  await demoDelay(800);
}

/** POST /newsletter (202 = accepted; double opt-in email from the backend). Demo: nothing is stored. */
export async function newsletterRequest(input: NewsletterRequest): Promise<void> {
  if (!IS_DEMO) return callApi(() => communicationApi.newsletter(input.email));
  await demoDelay(600);
}

/**
 * Demo only: the order is built and stored in this browser. Production checkout uses
 * placeOrder() in services/checkout.service.ts (server-priced, idempotent).
 */
export async function orderRequest(request: CreateOrderRequest): Promise<CreateOrderResponse> {
  if (!IS_DEMO) throw new BackendUnavailableError("use checkout.service placeOrder in production");
  await demoDelay(900);
  const now = new Date();
  return buildOrder(request.lines, request.values, checkoutTotals(request.lines, request.couponCode, request.values.deliveryMethod, now, request.freeDeliveryThreshold === undefined ? SITE_CONFIG.freeShippingThreshold : request.freeDeliveryThreshold), request.customerId, now);
}

/** POST /orders/track. Demo: looks in orders stored in this browser. */
export async function trackOrderRequest(request: TrackOrderRequest): Promise<TrackOrderResponse> {
  if (!IS_DEMO) return callApi(() => ordersApi.track(request.orderNumber.trim().toUpperCase(), request.phone));
  await demoDelay(300);
  const wanted = request.orderNumber.trim().toUpperCase();
  return useOrdersStore.getState().orders.find((o) => o.orderNumber.toUpperCase() === wanted && o.shippingAddress.phone === request.phone) ?? null;
}
