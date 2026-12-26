/** localStorage keys for persisted client state. The brand prefix replaced the project's earlier working name. */
export const STORAGE_KEYS = {
  auth: "kroybela-auth",
  cart: "kroybela-cart",
  locale: "kroybela-locale",
  orders: "kroybela-orders",
  recentlyViewed: "kroybela-recently-viewed",
  wishlist: "kroybela-wishlist",
} as const;

const LEGACY_PREFIX = "bajarplus-";
const PREFIX = "kroybela-";

/** One-time, non-destructive move of state saved under the old key names (runs before each store is created). */
export function migrateLegacyStorage(): void {
  try {
    // Even `typeof localStorage` throws when storage is blocked, so everything stays inside the try.
    if (typeof localStorage === "undefined") return;
    for (const key of Object.values(STORAGE_KEYS)) {
      const legacyKey = LEGACY_PREFIX + key.slice(PREFIX.length);
      const legacy = localStorage.getItem(legacyKey);
      if (legacy === null) continue;
      if (localStorage.getItem(key) === null) localStorage.setItem(key, legacy);
      localStorage.removeItem(legacyKey);
    }
  } catch {
    // Storage can be blocked (private mode); the stores then start empty, as before.
  }
}

// Runs once, when the first store module loads and before any store reads its saved state.
migrateLegacyStorage();
