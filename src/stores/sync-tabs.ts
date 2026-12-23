"use client";

/** Re-read a persisted store when another tab changes its localStorage key, so tabs do not drift apart. */
export function syncAcrossTabs(storageKey: string, store: { persist: { rehydrate: () => unknown } }) {
  if (typeof window === "undefined") return;
  window.addEventListener("storage", (event) => {
    if (event.key === storageKey || event.key === null) void store.persist.rehydrate();
  });
}
