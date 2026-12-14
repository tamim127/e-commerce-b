"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { SEED_ORDERS } from "@/data/orders";
import type { Order } from "@/types";

interface OrdersState {
  orders: Order[];
  placeOrder: (order: Order) => void;
}

export const useOrdersStore = create<OrdersState>()(
  persist(
    (set) => ({
      orders: SEED_ORDERS,
      placeOrder: (order) => set((state) => ({ orders: [order, ...state.orders] })),
    }),
    { name: "bajarplus-orders", storage: createJSONStorage(() => localStorage) },
  ),
);
