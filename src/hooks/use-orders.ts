"use client";

import { useCallback, useEffect, useState } from "react";
import { IS_DEMO } from "@/config/app-mode";
import { isAbortError } from "@/lib/api/client";
import { ordersApi } from "@/lib/api/storefront";
import { ordersForCustomer } from "@/lib/orders";
import { errorMessage } from "@/services/backend.service";
import { useAuthStore } from "@/stores/auth-store";
import { useOrdersStore } from "@/stores/orders-store";
import { onSessionEvent } from "@/stores/session-events";
import { useAuthReady } from "./use-auth-ready";
import type { Order } from "@/types";

/*
 * Customer orders. Demo: orders stored in this browser. Production: `GET /me/orders` and
 * `GET /me/orders/:orderNumber`, with a small in-memory stale-while-revalidate cache so Back/Forward
 * shows the last list instantly and then refreshes. Superseded requests are aborted.
 */

let listCache: Order[] | null = null;
const detailCache = new Map<string, Order>();

/** Drop cached orders (after placing/cancelling an order, and on sign-out). */
export function invalidateOrders(): void {
  listCache = null;
  detailCache.clear();
}

if (typeof window !== "undefined") onSessionEvent(() => invalidateOrders());

export interface OrdersResult {
  orders: Order[] | null;
  error: string | null;
  reload: () => void;
}

export function useCustomerOrders(): OrdersResult {
  const ready = useAuthReady();
  const user = useAuthStore((s) => s.user);
  const localOrders = useOrdersStore((s) => s.orders);
  const [remote, setRemote] = useState<{ orders: Order[] | null; error: string | null }>({ orders: listCache, error: null });
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const userId = user?.id;

  useEffect(() => {
    if (IS_DEMO || !ready || !userId) return;
    const controller = new AbortController();
    ordersApi
      .list({ signal: controller.signal })
      .then(({ orders }) => {
        listCache = orders;
        setRemote({ orders, error: null });
      })
      .catch((error: unknown) => {
        if (!isAbortError(error)) setRemote((prev) => ({ orders: prev.orders, error: errorMessage(error) }));
      });
    return () => controller.abort();
  }, [ready, userId, nonce]);

  if (!ready) return { orders: null, error: null, reload };
  if (IS_DEMO) return { orders: ordersForCustomer(localOrders, user), error: null, reload };
  return { ...remote, reload };
}

export interface OrderResult {
  order: Order | null | undefined; // undefined = loading, null = not found
  error: string | null;
  reload: () => void;
  replace: (order: Order) => void;
}

export function useCustomerOrder(id: string): OrderResult {
  const ready = useAuthReady();
  const user = useAuthStore((s) => s.user);
  const localOrders = useOrdersStore((s) => s.orders);
  const [remote, setRemote] = useState<{ id: string; order: Order | null | undefined; error: string | null }>(() => ({ id, order: detailCache.get(id), error: null }));
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const replace = useCallback(
    (order: Order) => {
      detailCache.set(id, order);
      listCache = null;
      setRemote({ id, order, error: null });
    },
    [id],
  );
  const userId = user?.id;

  useEffect(() => {
    if (IS_DEMO || !ready || !userId) return;
    const controller = new AbortController();
    ordersApi
      .get(id, { signal: controller.signal })
      .then((order) => {
        if (order) detailCache.set(id, order);
        setRemote({ id, order, error: null });
      })
      .catch((error: unknown) => {
        if (!isAbortError(error)) setRemote({ id, order: detailCache.get(id), error: errorMessage(error) });
      });
    return () => controller.abort();
  }, [ready, userId, id, nonce]);

  if (!ready) return { order: undefined, error: null, reload, replace };
  if (IS_DEMO) {
    const order = ordersForCustomer(localOrders, user).find((o) => o.id === id || o.orderNumber === id) ?? null;
    return { order, error: null, reload, replace };
  }
  const current = remote.id === id ? remote : { order: detailCache.get(id), error: null };
  return { order: current.order, error: current.error, reload, replace };
}
