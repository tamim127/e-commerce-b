import { useSyncExternalStore } from "react";

/**
 * Lazy toast facade. The notification library (about 35 KB of JavaScript) loads the first time something is
 * actually announced, not on every page view. Call sites keep the same `toast.success(...)` shape.
 */
type Options = { description?: string; action?: { label: string; onClick: () => void } };
type Kind = "message" | "success" | "error";

let requested = false;
let resolveMounted: () => void = () => {};
const mounted = new Promise<void>((resolve) => {
  resolveMounted = resolve;
});
const listeners = new Set<() => void>();

function request() {
  if (requested) return;
  requested = true;
  listeners.forEach((listener) => listener());
}

/** Used by the lazy toaster host. */
export function useToasterRequested(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => requested,
    () => false,
  );
}

/** Called by the host once the toaster is mounted and subscribed. */
export function markToasterMounted() {
  resolveMounted();
}

async function send(kind: Kind, message: string, options?: Options) {
  request();
  const [{ toast }] = await Promise.all([import("sonner"), mounted]);
  if (kind === "message") toast(message, options);
  else toast[kind](message, options);
}

export const toast = Object.assign((message: string, options?: Options) => void send("message", message, options), {
  success: (message: string, options?: Options) => void send("success", message, options),
  error: (message: string, options?: Options) => void send("error", message, options),
});
