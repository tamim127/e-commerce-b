"use client";

import { STORAGE_KEYS } from "./storage-keys";
import { syncAcrossTabs } from "./sync-tabs";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { IS_DEMO } from "@/config/app-mode";
import { wishlistApi } from "@/lib/api/storefront";
import { toast } from "@/lib/toast";
import { ApiError } from "@/types/api";
import { isSessionResolved, isSignedIn, onSessionEvent } from "./session-events";

interface WishlistState {
  productIds: string[];
  toggle: (productId: string) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const WISHLIST_ERROR = "উইশলিস্ট হালনাগাদ করা যায়নি। আবার চেষ্টা করুন।";

/**
 * Guests (and demo): local list in this browser. Production + signed in: every change is also written to
 * `/me/wishlist` (optimistic; on failure the server list is re-read). On sign-in the local list is merged
 * into the account; on sign-out the browser's copy is cleared.
 */
/**
 * Changes made before the session check finished (FS-004): the last intent per product. On "signed-in" the removals
 * are applied to the account (additions are covered by the merge of the local list); for a guest they are dropped.
 */
const pendingBeforeSession = new Map<string, boolean>();

async function pushChange(productId: string, saved: boolean) {
  if (IS_DEMO) return;
  if (!isSessionResolved()) {
    pendingBeforeSession.set(productId, saved);
    return;
  }
  if (!isSignedIn()) return;
  try {
    if (saved) await wishlistApi.add(productId);
    else await wishlistApi.remove(productId);
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : WISHLIST_ERROR);
    await pullFromServer();
  }
}

async function pullFromServer() {
  try {
    const { productIds } = await wishlistApi.get();
    useWishlistStore.setState({ productIds });
  } catch (error) {
    console.error("[wishlist] could not load the account wishlist:", error);
  }
}

/** Sign-in: add every locally saved product to the account, then adopt the account's list. */
async function mergeIntoAccount() {
  try {
    const removed = [...pendingBeforeSession].filter(([, saved]) => !saved).map(([id]) => id);
    pendingBeforeSession.clear();
    const { productIds: remote } = await wishlistApi.get();
    const missing = useWishlistStore.getState().productIds.filter((id) => !remote.includes(id) && !removed.includes(id));
    for (const id of removed.filter((id) => remote.includes(id))) {
      try {
        await wishlistApi.remove(id);
      } catch (error) {
        console.error("[wishlist] could not remove", id, error);
      }
    }
    for (const id of missing) {
      try {
        await wishlistApi.add(id);
      } catch (error) {
        console.error("[wishlist] could not merge", id, error); // e.g. product no longer exists
      }
    }
    await pullFromServer();
  } catch (error) {
    console.error("[wishlist] merge failed:", error);
  }
}

export const useWishlistStore = create<WishlistState>()(
  persist(
    (set, get) => ({
      productIds: [],
      toggle: (productId) => {
        const saved = !get().productIds.includes(productId);
        set((state) => ({
          productIds: saved ? [productId, ...state.productIds] : state.productIds.filter((id) => id !== productId),
        }));
        void pushChange(productId, saved);
      },
      remove: (productId) => {
        set((state) => ({ productIds: state.productIds.filter((id) => id !== productId) }));
        void pushChange(productId, false);
      },
      clear: () => {
        const ids = get().productIds;
        set({ productIds: [] });
        for (const id of ids) void pushChange(id, false);
      },
    }),
    {
      name: STORAGE_KEYS.wishlist,
      storage: createJSONStorage(() => localStorage),
      // v1: product ids changed with the catalogue source, so older entries are dropped.
      version: 1,
      migrate: () => ({ productIds: [] }) as unknown as WishlistState,
    },
  ),
);

syncAcrossTabs(STORAGE_KEYS.wishlist, useWishlistStore);

if (!IS_DEMO && typeof window !== "undefined") {
  onSessionEvent((event) => {
    if (event === "signed-in") void mergeIntoAccount();
    else {
      // Sign-out/expiry: the account's list stays on the account; this browser no longer shows it.
      pendingBeforeSession.clear();
      useWishlistStore.setState({ productIds: [] });
    }
  });
}
