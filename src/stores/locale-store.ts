"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { STORAGE_KEYS } from "./storage-keys";

export type Locale = "bn" | "en";

interface LocaleState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

/** Shopper's language choice. Bengali is the default; the choice is remembered in this browser. */
export const useLocaleStore = create<LocaleState>()(
  persist(
    (set) => ({
      locale: "bn",
      setLocale: (locale) => set({ locale }),
    }),
    {
      name: STORAGE_KEYS.locale,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
