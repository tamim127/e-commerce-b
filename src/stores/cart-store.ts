"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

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
  addItem: (productId: string, variantId: string | null, quantity?: number) => void;
  setQuantity: (lineId: string, quantity: number) => void;
  removeItem: (lineId: string) => void;
  setCoupon: (code: string | null) => void;
  clear: () => void;
}

export const makeLineId = (productId: string, variantId: string | null) => `${productId}::${variantId ?? "base"}`;

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      couponCode: null,
      addItem: (productId, variantId, quantity = 1) =>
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
        }),
      setQuantity: (lineId, quantity) =>
        set((state) => ({
          items: state.items.map((item) =>
            item.lineId === lineId ? { ...item, quantity: Math.min(MAX_QUANTITY, Math.max(1, quantity)) } : item,
          ),
        })),
      removeItem: (lineId) => set((state) => ({ items: state.items.filter((item) => item.lineId !== lineId) })),
      setCoupon: (code) => set({ couponCode: code }),
      clear: () => set({ items: [], couponCode: null }),
    }),
    {
      name: "bajarplus-cart",
      storage: createJSONStorage(() => localStorage),
      // v1: product ids changed when the catalogue moved to the live API, so older lines are dropped.
      version: 1,
      migrate: () => ({ items: [], couponCode: null }),
    },
  ),
);

export const selectCartCount = (items: CartLine[]) => items.reduce((sum, item) => sum + item.quantity, 0);
