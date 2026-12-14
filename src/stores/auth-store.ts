"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Address, Customer } from "@/types";

export type AddressInput = Omit<Address, "id" | "isDefault">;

export interface ProfileInput {
  fullName: string;
  email: string;
  phone: string;
}

export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

interface AuthState {
  user: Customer | null;
  /** Simulated sign-in: stores the customer locally. No password is kept or checked against a server. */
  signIn: (details: ProfileInput) => void;
  signOut: () => void;
  updateProfile: (details: ProfileInput) => void;
  saveAddress: (id: string | null, input: AddressInput, makeDefault?: boolean) => void;
  deleteAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      signIn: (details) =>
        set((state) =>
          state.user && state.user.email === details.email
            ? { user: { ...state.user, ...details } }
            : { user: { id: newId("cust"), ...details, addresses: [], createdAt: new Date().toISOString() } },
        ),
      signOut: () => set({ user: null }),
      updateProfile: (details) => set((state) => (state.user ? { user: { ...state.user, ...details } } : {})),
      saveAddress: (id, input, makeDefault = false) =>
        set((state) => {
          if (!state.user) return {};
          const targetId = id ?? newId("addr");
          const exists = state.user.addresses.some((a) => a.id === targetId);
          const next = exists
            ? state.user.addresses.map((a) => (a.id === targetId ? { ...a, ...input } : a))
            : [...state.user.addresses, { id: targetId, ...input, isDefault: false }];
          const makeTargetDefault = makeDefault || !state.user.addresses.some((a) => a.isDefault);
          const addresses = next.map((a) => (makeTargetDefault ? { ...a, isDefault: a.id === targetId } : a));
          return { user: { ...state.user, addresses } };
        }),
      deleteAddress: (id) =>
        set((state) => {
          if (!state.user) return {};
          let addresses = state.user.addresses.filter((a) => a.id !== id);
          if (addresses.length > 0 && !addresses.some((a) => a.isDefault)) {
            addresses = addresses.map((a, i) => ({ ...a, isDefault: i === 0 }));
          }
          return { user: { ...state.user, addresses } };
        }),
      setDefaultAddress: (id) =>
        set((state) =>
          state.user
            ? { user: { ...state.user, addresses: state.user.addresses.map((a) => ({ ...a, isDefault: a.id === id })) } }
            : {},
        ),
    }),
    { name: "bajarplus-auth", storage: createJSONStorage(() => localStorage) },
  ),
);
