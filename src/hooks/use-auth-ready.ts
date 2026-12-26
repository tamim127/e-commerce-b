"use client";

import { useIsHydrated } from "./use-hydrated";
import { useAuthStore } from "@/stores/auth-store";

/**
 * True once the signed-in state is known: after hydration (demo: persisted record) and, in production,
 * after `GET /auth/me` answered. Until then account UI shows skeletons, never the sign-in prompt.
 */
export function useAuthReady(): boolean {
  const hydrated = useIsHydrated();
  const status = useAuthStore((s) => s.status);
  return hydrated && status !== "unknown";
}
