"use client";

import { useEffect, useState, type ReactNode } from "react";
import { FlipCountdown, type FlipCountdownProps } from "@/components/shared/flip-countdown";
import { isSaleLive, msUntil } from "@/lib/sale";
import { serverNow, useServerClockOffset } from "@/lib/server-clock";

/**
 * Whether the sale window is running, by the server-corrected browser clock. The server render (and the first client
 * render) assume "live" because the server only renders a sale it got from `GET /campaigns/active`; the cached page may
 * be older than the campaign's end, so the browser re-checks and flips to false exactly at `endsAt`.
 */
export function useSaleLive(startsAt: string | undefined, endsAt: string | undefined): boolean {
  const offset = useServerClockOffset(Boolean(endsAt));
  const [live, setLive] = useState(true);
  useEffect(() => {
    if (!endsAt) return;
    let timer: number | undefined;
    const check = () => {
      const now = serverNow();
      const next = isSaleLive(startsAt, endsAt, now);
      setLive(next);
      if (next) timer = window.setTimeout(check, msUntil(endsAt, now) + 50);
    };
    check();
    return () => window.clearTimeout(timer);
  }, [startsAt, endsAt, offset]);
  return Boolean(endsAt) && live;
}

/** Renders its children only while the sale runs (no empty shell after the end). */
export function SaleGate({ startsAt, endsAt, children }: { startsAt?: string; endsAt: string; children: ReactNode }) {
  return useSaleLive(startsAt, endsAt) ? children : null;
}

/** Flip countdown to the campaign end, shifted by the server clock offset (the countdown itself reads the browser clock). */
export function SaleCountdown({ endsAt, ...props }: Omit<FlipCountdownProps, "endsAt"> & { endsAt: string }) {
  const offset = useServerClockOffset();
  const end = new Date(endsAt).getTime() - offset;
  return <FlipCountdown endsAt={end} {...props} />;
}
