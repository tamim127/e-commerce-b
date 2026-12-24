"use client";

import { STORAGE_KEYS } from "./storage-keys";
import { syncAcrossTabs } from "./sync-tabs";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { cleanSlugList, pushRecent } from "@/lib/discovery";

interface RecentlyViewedState {
  slugs: string[];
  record: (slug: string) => void;
  clear: () => void;
}

/** Local only (never sent to the API): newest first, deduplicated, max 12 (RECENTLY_VIEWED_MAX). */
export const useRecentlyViewedStore = create<RecentlyViewedState>()(
  persist(
    (set) => ({
      slugs: [],
      record: (slug) => set((state) => ({ slugs: pushRecent(state.slugs, slug) })),
      clear: () => set({ slugs: [] }),
    }),
    {
      name: STORAGE_KEYS.recentlyViewed,
      storage: createJSONStorage(() => localStorage),
      // Saved data is untrusted (older versions, manual edits): keep only valid unique slugs, capped.
      merge: (persisted, current) => ({ ...current, slugs: cleanSlugList((persisted as { slugs?: unknown } | undefined)?.slugs) }),
    },
  ),
);

syncAcrossTabs(STORAGE_KEYS.recentlyViewed, useRecentlyViewedStore);
