import { useSyncExternalStore } from "react";
import { estimateClockOffset } from "@/lib/sale";

/*
 * Browser clock corrected by the storefront server's clock. Sale banners are cached HTML, so their countdown runs in the
 * browser; a phone whose clock is wrong would otherwise show the wrong time left (or hide a running sale). One small
 * request (`GET /api/time`, never cached) per page load, started only by a component that shows a sale.
 */
let offset = 0;
let started = false;
const listeners = new Set<() => void>();

/** Current time as the server sees it (browser time until the first sync answers). */
export function serverNow(): number {
  return Date.now() + offset;
}

export function syncServerClock(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  const sentAt = Date.now();
  fetch("/api/time", { cache: "no-store", headers: { accept: "application/json" } })
    .then((res) => (res.ok ? (res.json() as Promise<{ now?: unknown }>) : null))
    .then((body) => {
      const receivedAt = Date.now();
      if (!body || typeof body.now !== "number") return;
      const next = estimateClockOffset(sentAt, body.now, receivedAt);
      // Below a second the difference is noise (round trip); keep the browser clock then.
      offset = Math.abs(next) < 1000 ? 0 : next;
      listeners.forEach((listener) => listener());
    })
    .catch(() => {
      /* offline or blocked: the browser clock is used */
    });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  syncServerClock();
  return () => listeners.delete(listener);
}

const noSubscribe = () => () => {};

/**
 * Server-minus-browser offset in ms (0 on the server and before the sync answers). Re-renders when it is known.
 * `enabled = false` (nothing on sale) neither subscribes nor starts the time request.
 */
export function useServerClockOffset(enabled = true): number {
  return useSyncExternalStore(
    enabled ? subscribe : noSubscribe,
    () => (enabled ? offset : 0),
    () => 0,
  );
}
