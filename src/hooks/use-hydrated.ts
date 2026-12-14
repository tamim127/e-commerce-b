import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** False during server rendering and the first client render, true afterwards. Avoids localStorage hydration mismatches. */
export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
