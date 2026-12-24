"use client";

import { STORAGE_KEYS } from "./storage-keys";
import { syncAcrossTabs } from "./sync-tabs";
import { create, type StateCreator, type StoreApi, type UseBoundStore } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { IS_DEMO } from "@/config/app-mode";
import { onUnauthenticated } from "@/lib/api/client";
import { mapCustomer } from "@/lib/api/mappers";
import { accountApi, authApi } from "@/lib/api/storefront";
import { toast } from "@/lib/toast";
import type { Address, Customer } from "@/types";
import type { SessionUser } from "@/types/api";
import { useOrdersStore } from "./orders-store";
import { emitSessionEvent, markSessionResolved } from "./session-events";

export type AddressInput = Omit<Address, "id" | "isDefault">;

export interface ProfileInput {
  fullName: string;
  email: string;
  phone: string;
  /** Needed by the API only when the email changes (re-authentication). Never stored client-side. */
  currentPassword?: string;
}

export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/**
 * unknown: production, session not checked yet (show skeletons, not the sign-in prompt).
 * authenticated / guest: known. Demo is always known (persisted local record).
 */
export type AuthStatus = "unknown" | "authenticated" | "guest";

interface AuthState {
  user: Customer | null;
  status: AuthStatus;
  /** Set when the API answered 401 for a signed-in user; the UI prompts for sign-in (the cart is kept). */
  sessionExpired: boolean;
  /**
   * Demo: simulated sign-in, stores the customer locally (no password kept or checked).
   * Production: never stores credentials; call setSessionUser() with the API's SessionUser instead.
   */
  signIn: (details: ProfileInput) => void;
  /** Production: after login/register, adopt the server session (loads addresses, merges cart/wishlist). */
  setSessionUser: (user: SessionUser) => Promise<void>;
  /** Production: GET /auth/me (+ addresses). Safe to call repeatedly. */
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (details: ProfileInput) => Promise<void>;
  saveAddress: (id: string | null, input: AddressInput, makeDefault?: boolean) => Promise<void>;
  deleteAddress: (id: string) => Promise<void>;
  setDefaultAddress: (id: string) => Promise<void>;
  acknowledgeSessionExpired: () => void;
}

// ---------- demo: local, persisted record (unchanged behaviour) ----------

const demoState: StateCreator<AuthState> = (set) => ({
  user: null,
  status: "guest",
  sessionExpired: false,
  signIn: (details) =>
    set((state) =>
      state.user && state.user.email === details.email
        ? { user: { ...state.user, ...details }, status: "authenticated" }
        : { user: { id: newId("cust"), ...details, addresses: [], createdAt: new Date().toISOString() }, status: "authenticated" },
    ),
  setSessionUser: async (user) => set({ user: { id: user.id ?? newId("cust"), fullName: user.fullName, email: user.email, phone: user.phone ?? "", addresses: [], createdAt: new Date().toISOString() }, status: "authenticated" }),
  refresh: async () => {},
  signOut: async () => {
    useOrdersStore.getState().clearPersonalOrders();
    set({ user: null, status: "guest" });
  },
  updateProfile: async ({ currentPassword: _ignored, ...details }) => {
    void _ignored; // a password is never kept in the demo record
    set((state) => (state.user ? { user: { ...state.user, ...details } } : {}));
  },
  saveAddress: async (id, input, makeDefault = false) =>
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
  deleteAddress: async (id) =>
    set((state) => {
      if (!state.user) return {};
      let addresses = state.user.addresses.filter((a) => a.id !== id);
      if (addresses.length > 0 && !addresses.some((a) => a.isDefault)) {
        addresses = addresses.map((a, i) => ({ ...a, isDefault: i === 0 }));
      }
      return { user: { ...state.user, addresses } };
    }),
  setDefaultAddress: async (id) =>
    set((state) =>
      state.user
        ? { user: { ...state.user, addresses: state.user.addresses.map((a) => ({ ...a, isDefault: a.id === id })) } }
        : {},
    ),
  acknowledgeSessionExpired: () => set({ sessionExpired: false }),
});

// ---------- production: server session is the only source; nothing personal in localStorage ----------

let refreshing: Promise<void> | null = null;

const apiState: StateCreator<AuthState> = (set, get) => {
  const loadAddresses = async (user: Customer): Promise<Customer> => {
    try {
      return { ...user, addresses: mapCustomer(user, await accountApi.addresses()).addresses };
    } catch (error) {
      console.error("[auth] addresses could not be loaded:", error);
      return user;
    }
  };

  const adopt = async (session: SessionUser) => {
    const wasSignedIn = get().status === "authenticated";
    const customer = await loadAddresses(mapCustomer(session));
    set({ user: customer, status: "authenticated", sessionExpired: false });
    if (!wasSignedIn) emitSessionEvent("signed-in");
  };

  const reloadAddresses = async () => {
    const user = get().user;
    if (!user) return;
    const addresses = mapCustomer(user, await accountApi.addresses()).addresses;
    set((state) => (state.user ? { user: { ...state.user, addresses } } : {}));
  };

  return {
    user: null,
    status: "unknown",
    sessionExpired: false,
    signIn: () => {
      throw new Error("signIn() is demo-only; use setSessionUser() with the API session");
    },
    setSessionUser: (user) => adopt(user),
    refresh: () => {
      refreshing ??= (async () => {
        try {
          const session = await authApi.me();
          if (session) await adopt(session);
          else {
            const wasSignedIn = get().status === "authenticated";
            set({ user: null, status: "guest" });
            if (wasSignedIn) emitSessionEvent("signed-out");
            else markSessionResolved();
          }
        } catch (error) {
          // API unreachable: treat as signed out for this view, keep trying on the next refresh.
          console.error("[auth] session check failed:", error);
          if (get().status === "unknown") set({ status: "guest" });
          markSessionResolved();
        } finally {
          refreshing = null;
        }
      })();
      return refreshing;
    },
    signOut: async () => {
      try {
        await authApi.logout();
      } finally {
        set({ user: null, status: "guest", sessionExpired: false });
        emitSessionEvent("signed-out");
      }
    },
    updateProfile: async (details) => {
      const profile = await accountApi.updateProfile({
        fullName: details.fullName,
        phone: details.phone,
        // Email changes are sent only when changed (the API then marks it unverified and mails the new address).
        ...(details.email !== get().user?.email ? { email: details.email, currentPassword: details.currentPassword } : {}),
      });
      set((state) => (state.user ? { user: { ...state.user, fullName: profile.fullName, phone: profile.phone ?? details.phone, email: profile.email ?? state.user.email } } : {}));
    },
    saveAddress: async (id, input, makeDefault = false) => {
      if (id) await accountApi.updateAddress(id, { ...input, ...(makeDefault ? { isDefault: true } : {}) });
      else await accountApi.createAddress({ ...input, isDefault: makeDefault });
      await reloadAddresses();
    },
    deleteAddress: async (id) => {
      await accountApi.deleteAddress(id);
      await reloadAddresses();
    },
    setDefaultAddress: async (id) => {
      await accountApi.setDefaultAddress(id);
      await reloadAddresses();
    },
    acknowledgeSessionExpired: () => set({ sessionExpired: false }),
  };
};

const AUTH_PATHS = ["/auth/login", "/auth/register", "/auth/me", "/auth/logout", "/auth/password-reset", "/auth/change-password"];

function createAuthStore(): UseBoundStore<StoreApi<AuthState>> {
  if (!IS_DEMO) {
    const store = create<AuthState>()(apiState);
    if (typeof window !== "undefined") {
      // Production keeps no user record in the browser: drop anything a demo build left behind.
      try {
        localStorage.removeItem(STORAGE_KEYS.auth);
      } catch {
        // storage blocked: nothing stored either
      }
      // Any 401 while signed in means the session ended (expired/revoked): clear the user, keep the cart, prompt sign-in.
      onUnauthenticated((path) => {
        if (AUTH_PATHS.some((p) => path.startsWith(p))) return;
        if (store.getState().status !== "authenticated") return;
        store.setState({ user: null, status: "guest", sessionExpired: true });
        emitSessionEvent("expired");
        toast.error("আপনার সেশন শেষ হয়েছে", { description: "আবার লগইন করুন। আপনার কার্ট সংরক্ষিত আছে।" });
      });
      void store.getState().refresh();
      // Another tab signed in or out: re-check when this tab becomes visible again.
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") void store.getState().refresh();
      });
    }
    return store;
  }
  const store = create<AuthState>()(
    persist(demoState, {
      name: STORAGE_KEYS.auth,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ user: state.user }) as AuthState,
      merge: (persisted, current) => {
        const user = (persisted as Partial<AuthState> | undefined)?.user ?? null;
        return { ...current, user, status: user ? "authenticated" : "guest" };
      },
    }),
  );
  syncAcrossTabs(STORAGE_KEYS.auth, store);
  return store;
}

export const useAuthStore = createAuthStore();
