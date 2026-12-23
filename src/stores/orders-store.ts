"use client";

import { STORAGE_KEYS } from "./storage-keys";
import { syncAcrossTabs } from "./sync-tabs";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { IS_DEMO } from "@/config/app-mode";
import { SEED_ORDERS } from "@/data/orders";
import type { Order } from "@/types";

interface OrdersState {
  orders: Order[];
  placeOrder: (order: Order) => void;
  /** Remove orders that belong to the person using this browser (everything except the bundled demo orders). */
  clearPersonalOrders: () => void;
}

export const useOrdersStore = create<OrdersState>()(
  persist(
    (set) => ({
      // Fabricated sample orders exist in demo mode only.
      orders: IS_DEMO ? SEED_ORDERS : [],
      placeOrder: (order) => set((state) => ({ orders: [order, ...state.orders] })),
      clearPersonalOrders: () => set((state) => ({ orders: state.orders.filter((o) => o.customerId === "demo") })),
    }),
    { name: STORAGE_KEYS.orders, storage: createJSONStorage(() => localStorage) },
  ),
);

syncAcrossTabs(STORAGE_KEYS.orders, useOrdersStore);
