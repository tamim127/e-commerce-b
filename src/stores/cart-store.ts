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

interface CartState {
  items: CartLine[];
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

// Server operations run one after another so a fast "+ + -" sequence reaches the API in order.
let queue: Promise<unknown> = Promise.resolve();
const enqueue = <T,>(task: () => Promise<T>): Promise<T> => {
  const next = queue.then(task, task);
  queue = next.catch(() => undefined);
  return next;
};

const CART_ERROR = "কার্ট হালনাগাদ করা যায়নি। আবার চেষ্টা করুন।";

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => {
      /** Adopt the server cart as truth: prices, stock, quantities and coupon. */
      const adopt = (cart: ServerCart) => set({ server: cart, items: linesFromServer(cart), couponCode: cart.couponCode, syncError: null });

      /** Run a server mutation; on failure tell the user and re-read the server cart (server wins). */
      const mutate = (task: () => Promise<ServerCart>) => {
        if (IS_DEMO) return;
        void enqueue(async () => {
          try {
            adopt(await task());
          } catch (error) {
            if (isAbortError(error)) return;
            toast.error(error instanceof ApiError ? error.message : CART_ERROR);
            await get().refreshFromServer();
          }
        });
      };

      const serverId = async (lineId: string): Promise<string | undefined> => {
        const find = () => get().server?.lines.find((l) => l.lineId === lineId)?.serverId;
        if (find()) return find();
        await get().refreshFromServer();
        return find();
      };

      return {
        items: [],
        couponCode: null,
        server: null,
        syncError: null,
        addItem: (productId, variantId, quantity = 1) => {
          set((state) => {
            const lineId = makeLineId(productId, variantId);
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
          mutate(() => cartApi.add(productId, variantId, Math.min(MAX_QUANTITY, quantity)));
        },
        setQuantity: (lineId, quantity) => {
          const next = Math.min(MAX_QUANTITY, Math.max(1, quantity));
          set((state) => ({ items: state.items.map((item) => (item.lineId === lineId ? { ...item, quantity: next } : item)) }));
          mutate(async () => {
            const id = await serverId(lineId);
            if (id) return cartApi.setQuantity(id, next);
            const line = get().items.find((item) => item.lineId === lineId);
            return line ? cartApi.add(line.productId, line.variantId, next) : cartApi.get();
          });
        },
        removeItem: (lineId) => {
          set((state) => ({ items: state.items.filter((item) => item.lineId !== lineId) }));
          mutate(async () => {
            const id = await serverId(lineId);
            return id ? cartApi.remove(id) : cartApi.get();
          });
        },
        setCoupon: (code) => set({ couponCode: code }),
        clear: () => {
          set({ items: [], couponCode: null });
          mutate(() => cartApi.clear());
        },
        refreshFromServer: async () => {
          if (IS_DEMO) return null;
          try {
            let cart = await cartApi.get();
            // A cart built while the API was unreachable (or before a guest cookie existed) is pushed once;
            // otherwise the server cart wins.
            const local = get().items;
            if (cart.lines.length === 0 && local.length > 0 && get().server === null) {
              for (const item of local) cart = await cartApi.add(item.productId, item.variantId, item.quantity);
            }
            adopt(cart);
            return cart;
          } catch (error) {
            if (!isAbortError(error)) set({ syncError: error instanceof ApiError ? error.message : CART_ERROR });
            return null;
          }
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
      partialize: (state) => ({ items: state.items, couponCode: state.couponCode }) as CartState,
      // v1: product ids changed when the catalogue moved to the live API, so older lines are dropped.
      version: 1,
      migrate: () => ({ items: [], couponCode: null }) as unknown as CartState,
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
      useCartStore.setState({ items: [], couponCode: null, server: null });
    } else if (event === "expired") {
      // The session's cart is no longer readable; push the locally cached lines into a new guest cart.
      useCartStore.setState({ server: null });
    }
    // signed-in: the API merged the guest cart into the account cart; expired: keep the local cart and re-sync.
    void useCartStore.getState().refreshFromServer();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void useCartStore.getState().refreshFromServer();
  });
}
