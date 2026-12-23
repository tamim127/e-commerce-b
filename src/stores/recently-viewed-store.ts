"use client";

import { STORAGE_KEYS } from "./storage-keys";
import { syncAcrossTabs } from "./sync-tabs";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

const MAX_ITEMS = 10;

interface RecentlyViewedState {
  slugs: string[];
  record: (slug: string) => void;
}

export const useRecentlyViewedStore = create<RecentlyViewedState>()(
  persist(
    (set) => ({
      slugs: [],
      record: (slug) =>
        set((state) => ({ slugs: [slug, ...state.slugs.filter((s) => s !== slug)].slice(0, MAX_ITEMS) })),
    }),
    { name: STORAGE_KEYS.recentlyViewed, storage: createJSONStorage(() => localStorage) },
  ),
);

syncAcrossTabs(STORAGE_KEYS.recentlyViewed, useRecentlyViewedStore);
