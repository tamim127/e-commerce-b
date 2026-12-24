"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { X, Zap } from "lucide-react";
import { remainingParts } from "@/components/shared/flip-countdown";
import { toBengaliDigits } from "@/lib/format";
import { serverNow, useServerClockOffset } from "@/lib/server-clock";
import { useSaleLive } from "./sale-live";

const EVENT = "kroybela:sale-strip";
const keyFor = (id: string) => `kroybela-sale-strip-dismissed:${id}`;

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}

function readDismissed(id: string): boolean {
  try {
    return window.sessionStorage.getItem(keyFor(id)) === "1";
  } catch {
    return false; // storage blocked: show the strip
  }
}

/** "২ দিন ০৫:১২:০৯" style compact time left (visual only; the accessible text is the end date). */
function useTimeLeft(endsAt: string): string | null {
  const offset = useServerClockOffset();
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    const end = new Date(endsAt).getTime();
    let timer: number | undefined;
    const tick = () => {
      const now = serverNow();
      const p = remainingParts(end, now);
      const hms = [p.hours, p.minutes, p.seconds].map((n) => String(n).padStart(2, "0")).join(":");
      setText(toBengaliDigits(p.days > 0 ? `${p.days} দিন ${hms}` : hms));
      if (p.total > 0) timer = window.setTimeout(tick, 1000 - (now % 1000) + 5);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [endsAt, offset]);
  return text;
}

interface SaleStripBarProps {
  id: string;
  name: string;
  headline: string;
  startsAt: string;
  endsAt: string;
}

/** Dismissible for the browser session (per campaign); disappears by itself when the campaign ends. */
export function SaleStripBar({ id, name, headline, startsAt, endsAt }: SaleStripBarProps) {
  const dismissed = useSyncExternalStore(subscribe, () => readDismissed(id), () => false);
  const live = useSaleLive(startsAt, endsAt);
  const left = useTimeLeft(endsAt);
  if (dismissed || !live) return null;

  return (
    <section aria-label="চলমান সেল" data-testid="sale-strip" className="kb-sale-band relative text-white">
      <div className="container-page flex min-h-10 items-center justify-center gap-x-2.5 py-1.5 pr-11 text-center text-xs sm:text-sm">
        <Zap className="size-4 shrink-0 fill-amber-300 text-amber-300" aria-hidden />
        <p className="min-w-0 truncate">
          <strong className="font-bold text-amber-100 max-sm:sr-only">{name}</strong>
          <span aria-hidden className="max-sm:hidden"> · </span>
          <span className="font-semibold">{headline}</span>
          {left ? (
            <span className="hidden md:inline" aria-hidden>
              {" "}
              · শেষ হতে বাকি <span className="font-semibold tabular-nums">{left}</span>
            </span>
          ) : null}
        </p>
        <Link
          href="/sale"
          prefetch={false}
          className="shrink-0 rounded-md bg-amber-300 px-2.5 py-1 text-xs font-bold text-ink-900 transition hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          দেখুন<span className="sr-only">: {name}</span>
        </Link>
      </div>
      <button
        type="button"
        onClick={() => {
          try {
            window.sessionStorage.setItem(keyFor(id), "1");
          } catch {
            /* storage blocked: the strip comes back on the next page */
          }
          window.dispatchEvent(new Event(EVENT));
        }}
        aria-label="সেলের ঘোষণা বন্ধ করুন"
        className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-white/85 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
      >
        <X className="size-4" aria-hidden />
      </button>
    </section>
  );
}
