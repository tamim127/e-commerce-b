import { useSyncExternalStore } from "react";

/**
 * The current /search term, published by the search page and read by the header search box.
 * The header cannot read search params itself: that would make it dynamic and stream it in after the
 * page shell, shifting the layout.
 */
let current = "";
const listeners = new Set<() => void>();

export function setPublishedSearchQuery(value: string) {
  if (value === current) return;
  current = value;
  listeners.forEach((listener) => listener());
}

export function usePublishedSearchQuery(): string {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => current,
    () => "",
  );
}
