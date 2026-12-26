"use client";

import { STORAGE_KEYS } from "./storage-keys";
import { syncAcrossTabs } from "./sync-tabs";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { IS_DEMO } from "@/config/app-mode";
import { isAbortError } from "@/lib/api/client";
import type { ServerCart } from "@/lib/api/mappers";
import { cartApi } from "@/lib/api/storefront";
import { toast } from "@/lib/toast";
import { ApiError } from "@/types/api";
import { onSessionEvent } from "./session-events";

export const MAX_QUANTITY = 10;

export interface CartLine {
  lineId: string;
  productId: string;
  variantId: string | null;
  quantity: number;
}

/** An add the server has not confirmed yet: the line's intended absolute quantity (persisted, replayed). */
export interface PendingAdd {
  productId: string;
  variantId: string | null;
  quantity: number;
}

interface CartState {
  items: CartLine[];
  /**
   * Production (persisted): adds sent but not confirmed by a response, keyed by lineId. Written BEFORE the request,
   * so an add cut off by a page change (FS-008) survives and is replayed by the next sync until the server confirms.
   */
  pendingAdds: Record<string, PendingAdd>;
  couponCode: string | null;
  /**
   * Production only (never persisted): the API cart, the source of truth for prices, stock and totals.
   * null until the first `GET /cart` answered.
   */
  server: ServerCart | null;
  /** Production: last cart sync failure (shown on the cart page with a retry). */
  syncError: string | null;
  addItem: (productId: string, variantId: string | null, quantity?: number) => void;
  setQuantity: (lineId: string, quantity: number) => void;
  removeItem: (lineId: string) => void;
  setCoupon: (code: string | null) => void;
  clear: () => void;
  /** Production: GET /cart (reconciled with the local cache). Resolves to null on failure. */
  refreshFromServer: () => Promise<ServerCart | null>;
  /** Production: POST /cart/coupon. Throws ApiError (e.g. COUPON_INVALID) for the form to show. */
  applyCoupon: (code: string) => Promise<ServerCart>;
  /** Production: DELETE /cart/coupon. */
  removeCoupon: () => Promise<void>;
}

export const makeLineId = (productId: string, variantId: string | null) => `${productId}::${variantId ?? "base"}`;

const linesFromServer = (cart: ServerCart): CartLine[] =>
  cart.lines.map((line) => ({ lineId: line.lineId, productId: line.product.id, variantId: line.variant?.id ?? null, quantity: line.requested }));

// Server operations (mutations AND syncs) run one after another so a fast "+ + -" sequence reaches the API in order
// and start-up syncs cannot interleave with an add (FS-008). Code already running inside a queued task must call
// the unqueued sync (syncNow) directly, never refreshFromServer, or it would wait for itself.
let queue: Promise<unknown> = Promise.resolve();
/** Number of tasks ever queued; lets a sync request reuse a queued sync only if nothing was queued after it. */
let queuedTasks = 0;
const enqueue = <T,>(task: () => Promise<T>): Promise<T> => {
  queuedTasks += 1;
  const next = queue.then(task, task);
  queue = next.catch(() => undefined);
  return next;
};

/**
 * Lines cached in this browser that the server may not have yet (loaded from storage, or kept after a session
 * expired). Only these are ever pushed by a sync; lines added in this page view travel through their own queued
 * mutation, so they are never sent twice. Emptied after the first successful sync.
 */
let cachedLines: CartLine[] = [];

/** lineIds whose add mutation is queued in THIS page view (not persisted): a sync must not replay those. */
const addsInFlight = new Map<string, number>();
const trackInFlight = (lineId: string, delta: 1 | -1) => {
  const next = (addsInFlight.get(lineId) ?? 0) + delta;
  if (next > 0) addsInFlight.set(lineId, next);
  else addsInFlight.delete(lineId);
};

/** Resolves once the persisted local cart is loaded, so a sync never mistakes "not loaded yet" for "empty". */
const whenHydrated = (): Promise<void> =>
  new Promise((resolve) => {
    if (useCartStore.persist.hasHydrated()) resolve();
    else {
      const off = useCartStore.persist.onFinishHydration(() => {
        off();
        resolve();
      });
    }
  });

const CART_ERROR = "কার্ট হালনাগাদ করা যায়নি। আবার চেষ্টা করুন।";

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => {
      /** Adopt the server cart as truth: prices, stock, quantities and coupon. */
      // Unconfirmed adds stay visible at their intended quantity until the server confirms or rejects them.
      const adopt = (cart: ServerCart) => {
        const pending = get().pendingAdds;
        const lines = linesFromServer(cart).map((line) => (pending[line.lineId] ? { ...line, quantity: pending[line.lineId].quantity } : line));
        for (const [lineId, add] of Object.entries(pending)) {
          if (!lines.some((line) => line.lineId === lineId)) lines.push({ lineId, productId: add.productId, variantId: add.variantId, quantity: add.quantity });
        }
        set({ server: cart, items: lines, couponCode: cart.couponCode, syncError: null });
      };

      const dropPending = (lineId: string, onlyIfQuantity?: number) => {
        const current = get().pendingAdds[lineId];
        if (!current || (onlyIfQuantity !== undefined && current.quantity !== onlyIfQuantity)) return;
        const rest = { ...get().pendingAdds };
        delete rest[lineId];
        set({ pendingAdds: rest });
      };

      /** "Set, not add": after an add, correct the server line to the intended quantity if it differs. */
      const settle = async (cart: ServerCart, lineId: string, target: number): Promise<ServerCart> => {
        const line = cart.lines.find((l) => l.lineId === lineId);
        return line?.serverId && line.requested !== target ? cartApi.setQuantity(line.serverId, target) : cart;
      };

      /** Make the server hold `target` of a pending line: add when absent, correct when different. */
      const replay = async (cart: ServerCart, lineId: string, add: PendingAdd): Promise<ServerCart> => {
        const line = cart.lines.find((l) => l.lineId === lineId);
        if (!line) return settle(await cartApi.add(add.productId, add.variantId, add.quantity), lineId, add.quantity);
        return line.serverId && line.requested !== add.quantity ? cartApi.setQuantity(line.serverId, add.quantity) : cart;
      };

      /** Run a server mutation; on failure tell the user and re-read the server cart (server wins). */
      const mutate = (task: () => Promise<ServerCart>) => {
        if (IS_DEMO) return;
        void enqueue(async () => {
          try {
            adopt(await task());
          } catch (error) {
            if (isAbortError(error)) return;
            toast.error(error instanceof ApiError ? error.message : CART_ERROR);
            await syncNow();
          }
        });
      };

      const serverId = async (lineId: string): Promise<string | undefined> => {
        const find = () => get().server?.lines.find((l) => l.lineId === lineId)?.serverId;
        if (find()) return find();
        await syncNow();
        return find();
      };

      /**
       * GET /cart, reconciled with the local cache. Runs inside the queue. A cart built while the API was unreachable
       * (or before a guest cookie existed) is pushed once, with "set quantity" semantics: if the server already holds
       * the line (e.g. an add whose response was lost to a navigation), it is corrected to the local quantity instead
       * of being added on top. Otherwise the server cart wins.
       */
      const syncNow = async (): Promise<ServerCart | null> => {
        try {
          await whenHydrated();
          let cart = await cartApi.get();
          const local = cachedLines;
          if (get().server === null && local.length > 0 && cart.lines.length === 0) {
            for (const item of local) {
              if (get().pendingAdds[item.lineId]) continue; // replayed below at its intended quantity
              cart = await settle(await cartApi.add(item.productId, item.variantId, item.quantity), item.lineId, item.quantity);
            }
          }
          cachedLines = [];
          // Adds cut off before the server confirmed them (earlier page view): replay until confirmed.
          for (const [lineId, add] of Object.entries(get().pendingAdds)) {
            if (addsInFlight.has(lineId)) continue; // this page's own queued mutation will send it
            try {
              cart = await replay(cart, lineId, add);
              dropPending(lineId, add.quantity);
            } catch (error) {
              if (error instanceof ApiError && !(error.status >= 500)) dropPending(lineId); // rejected (e.g. out of stock): stop replaying
              else throw error;
            }
          }
          adopt(cart);
          return cart;
        } catch (error) {
          if (!isAbortError(error)) set({ syncError: error instanceof ApiError ? error.message : CART_ERROR });
          return null;
        }
      };

      // Several triggers at start-up (hydration, session event, tab focus) collapse into one queued sync, unless a
      // mutation was queued after it (then the caller needs a read that reflects that mutation).
      let queuedSync: { promise: Promise<ServerCart | null>; position: number } | null = null;

      return {
        items: [],
        pendingAdds: {},
        couponCode: null,
        server: null,
        syncError: null,
        addItem: (productId, variantId, quantity = 1) => {
          const lineId = makeLineId(productId, variantId);
          set((state) => {
            const existing = state.items.find((item) => item.lineId === lineId);
            if (existing) {
              return {
                items: state.items.map((item) =>
                  item.lineId === lineId ? { ...item, quantity: Math.min(MAX_QUANTITY, item.quantity + quantity) } : item,
                ),
              };
            }
            return { items: [...state.items, { lineId, productId, variantId, quantity: Math.min(MAX_QUANTITY, quantity) }] };
          });
          if (IS_DEMO) return;
          const target = get().items.find((item) => item.lineId === lineId)?.quantity ?? Math.min(MAX_QUANTITY, quantity);
          // Journal first (persisted synchronously), then send: a navigation that aborts the request cannot lose it.
          set((state) => ({ pendingAdds: { ...state.pendingAdds, [lineId]: { productId, variantId, quantity: target } } }));
          trackInFlight(lineId, 1);
          void enqueue(async () => {
            try {
              const cart = await settle(await cartApi.add(productId, variantId, Math.min(MAX_QUANTITY, quantity)), lineId, target);
              dropPending(lineId, target);
              adopt(cart);
            } catch (error) {
              if (isAbortError(error)) return; // kept in the journal; the next sync replays it
              if (error instanceof ApiError && !(error.status >= 500)) dropPending(lineId);
              toast.error(error instanceof ApiError ? error.message : CART_ERROR);
              await syncNow();
            } finally {
              trackInFlight(lineId, -1);
            }
          });
        },
        setQuantity: (lineId, quantity) => {
          const next = Math.min(MAX_QUANTITY, Math.max(1, quantity));
          set((state) => ({
            items: state.items.map((item) => (item.lineId === lineId ? { ...item, quantity: next } : item)),
            ...(state.pendingAdds[lineId] ? { pendingAdds: { ...state.pendingAdds, [lineId]: { ...state.pendingAdds[lineId], quantity: next } } } : {}),
          }));
          mutate(async () => {
            const id = await serverId(lineId);
            if (id) return cartApi.setQuantity(id, next);
            const line = get().items.find((item) => item.lineId === lineId);
            return line ? cartApi.add(line.productId, line.variantId, next) : cartApi.get();
          });
        },
        removeItem: (lineId) => {
          set((state) => ({ items: state.items.filter((item) => item.lineId !== lineId) }));
          dropPending(lineId);
          mutate(async () => {
            const id = await serverId(lineId);
            return id ? cartApi.remove(id) : cartApi.get();
          });
        },
        setCoupon: (code) => set({ couponCode: code }),
        clear: () => {
          set({ items: [], couponCode: null, pendingAdds: {} });
          mutate(() => cartApi.clear());
        },
        refreshFromServer: () => {
          if (IS_DEMO) return Promise.resolve(null);
          if (queuedSync && queuedSync.position === queuedTasks) return queuedSync.promise;
          const promise = enqueue(() => {
            if (queuedSync?.promise === promise) queuedSync = null; // a trigger after this point needs a new read
            return syncNow();
          });
          queuedSync = { promise, position: queuedTasks };
          return promise;
        },
        applyCoupon: (code) =>
          enqueue(async () => {
            const cart = await cartApi.applyCoupon(code.trim().toUpperCase());
            adopt(cart);
            return cart;
          }),
        removeCoupon: () =>
          enqueue(async () => {
            adopt(await cartApi.removeCoupon());
          }),
      };
    },
    {
      name: STORAGE_KEYS.cart,
      storage: createJSONStorage(() => localStorage),
      // Only the line intent is cached locally; prices/stock/totals always come from the catalogue (demo) or the API.
      onRehydrateStorage: () => (state) => {
        cachedLines = state?.items ?? [];
      },
      partialize: (state) => ({ items: state.items, couponCode: state.couponCode, pendingAdds: state.pendingAdds }) as CartState,
      // v1: product ids changed when the catalogue moved to the live API, so older lines are dropped.
      version: 1,
      migrate: () => ({ items: [], couponCode: null, pendingAdds: {} }) as unknown as CartState,
    },
  ),
);

export const selectCartCount = (items: CartLine[]) => items.reduce((sum, item) => sum + item.quantity, 0);

syncAcrossTabs(STORAGE_KEYS.cart, useCartStore);

if (!IS_DEMO && typeof window !== "undefined") {
  // First sync once the persisted cache is loaded; afterwards follow sign-in/out and tab focus.
  const start = () => void useCartStore.getState().refreshFromServer();
  if (useCartStore.persist.hasHydrated()) start();
  else useCartStore.persist.onFinishHydration(start);
  onSessionEvent((event) => {
    if (event === "signed-out") {
      // The account's cart stays on the account; this browser starts a fresh guest cart.
      useCartStore.setState({ items: [], couponCode: null, server: null, pendingAdds: {} });
    } else if (event === "expired") {
      // The session's cart is no longer readable; push the locally cached lines into a new guest cart.
      cachedLines = useCartStore.getState().items;
      useCartStore.setState({ server: null });
    }
    // signed-in: the API merged the guest cart into the account cart; expired: keep the local cart and re-sync.
    void useCartStore.getState().refreshFromServer();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void useCartStore.getState().refreshFromServer();
  });
}
