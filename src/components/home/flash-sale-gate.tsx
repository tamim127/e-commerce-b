"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { flashSaleStatus } from "@/lib/flash-sale";

const EndedContext = createContext<() => void>(() => {});

/** Lets the countdown tell the gate that the campaign just ended. */
export const useFlashSaleEnded = () => useContext(EndedContext);

const subscribe = () => () => {};

/**
 * Hides the flash-sale panel as soon as the browser clock says the window is not active
 * (the server may have rendered it from a page cached for up to an hour).
 * The server snapshot keeps the server's decision, so hydration cannot mismatch.
 */
export function FlashSaleGate({ startsAt, endsAt, children }: { startsAt?: string; endsAt?: string; children: ReactNode }) {
  const [ended, setEnded] = useState(false);
  const outsideWindow = useSyncExternalStore(
    subscribe,
    () => flashSaleStatus(startsAt, endsAt, Date.now()) !== "active",
    () => false,
  );

  if (ended || outsideWindow) return null;
  return <EndedContext.Provider value={() => setEnded(true)}>{children}</EndedContext.Provider>;
}
