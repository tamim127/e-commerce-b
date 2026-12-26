/*
 * Production checkout orchestration (browser). Demo checkout stays in backend.service orderRequest().
 *  - totals: POST /checkout/quote (server prices, shipping, coupon, tax)
 *  - order:  POST /orders with an Idempotency-Key that is fixed per attempt (same payload -> same key)
 *  - payment: POST /payments/initiate for online methods (sandbox redirect when enabled); "paid" is only
 *    ever read from GET /orders/:n/payment-status, never inferred from the return URL.
 */
import { newIdempotencyKey } from "@/lib/api/client";
import { checkoutApi, ordersApi, type CreateOrderPayload, type PlacedOrder } from "@/lib/api/storefront";
import type { Order, PaymentStatus } from "@/types";
import { callApi } from "./backend.service";

const TOKEN_PREFIX = "kroybela-order-token:";

/** Guest order access tokens live in sessionStorage only (this tab session), never in localStorage. */
export function rememberOrderToken(orderNumber: string, token: string): void {
  try {
    sessionStorage.setItem(TOKEN_PREFIX + orderNumber, token);
  } catch {
    // storage blocked: the success page then shows the tracking link instead of the summary
  }
}

export function readOrderToken(orderNumber: string): string | undefined {
  try {
    return sessionStorage.getItem(TOKEN_PREFIX + orderNumber) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * One idempotency key per checkout attempt: re-submitting the same payload (double click, retry after a
 * timeout) reuses the key, so the API returns the original order instead of creating a second one.
 * A changed payload is a new attempt and gets a new key.
 */
export function createAttemptKeys() {
  let last: { payload: string; key: string } | null = null;
  return {
    keyFor(payload: unknown): string {
      const serialized = JSON.stringify(payload);
      if (!last || last.payload !== serialized) last = { payload: serialized, key: newIdempotencyKey() };
      return last.key;
    },
    reset() {
      last = null;
    },
  };
}

export async function placeOrder(payload: CreateOrderPayload, idempotencyKey: string): Promise<PlacedOrder> {
  const placed = await callApi(() => checkoutApi.placeOrder(payload, idempotencyKey));
  if (placed.accessToken) rememberOrderToken(placed.order.orderNumber, placed.accessToken);
  return placed;
}

/** Only relative URLs or http(s) URLs are followed (never javascript:/data:). */
export function safeRedirectUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Online payment: asks the API to start it. Returns the provider redirect (sandbox page when enabled) or null
 * when nothing needs to happen in the browser (e.g. cash on delivery).
 */
export async function startPayment(orderNumber: string, accessToken?: string): Promise<string | null> {
  const result = await callApi(() => checkoutApi.initiatePayment(orderNumber, newIdempotencyKey(), accessToken));
  return safeRedirectUrl(result.redirectUrl);
}

/** The order for the success page: the customer's own order, or the guest order via its access token. */
export async function loadPlacedOrder(orderNumber: string, signedIn: boolean, signal?: AbortSignal): Promise<Order | null> {
  if (signedIn) {
    const own = await callApi(() => ordersApi.get(orderNumber, { signal }));
    if (own) return own;
  }
  const token = readOrderToken(orderNumber);
  return token ? callApi(() => ordersApi.getGuest(orderNumber, token, { signal })) : null;
}

/** Sends a new send-money proof for an order whose earlier proof was rejected; returns the updated order. */
export async function submitPaymentProof(orderNumber: string, proof: { wallet?: string; senderNumber: string; trxId: string }): Promise<Order> {
  return callApi(() => checkoutApi.submitProof(orderNumber, proof, readOrderToken(orderNumber)));
}

export async function loadPaymentStatus(orderNumber: string, signal?: AbortSignal): Promise<PaymentStatus> {
  const { status } = await callApi(() => checkoutApi.paymentStatus(orderNumber, readOrderToken(orderNumber), { signal }));
  return status;
}
