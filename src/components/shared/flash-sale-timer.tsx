"use client";

import { useEffect, useState } from "react";
import { useFlashSaleEnded } from "@/components/home/flash-sale-gate";
import { secondsRemaining } from "@/lib/flash-sale";
import { useLocale } from "@/lib/i18n/use-locale";
import { localDigits } from "./locale-digits";

interface Remaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function split(total: number): Remaining {
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

interface FlashSaleTimerProps {
  endsAt: string;
}

/** Live countdown. Shows placeholders until mounted (no hydration mismatch); stops its timer at zero and on unmount. */
export function FlashSaleTimer({ endsAt }: FlashSaleTimerProps) {
  const { locale, pick } = useLocale();
  const onEnded = useFlashSaleEnded();
  const [remaining, setRemaining] = useState<Remaining | null>(null);

  useEffect(() => {
    const id = window.setInterval(tick, 1000);
    function tick() {
      const total = secondsRemaining(endsAt, Date.now());
      setRemaining(split(total));
      if (total <= 0) {
        window.clearInterval(id);
        onEnded();
      }
    }
    tick();
    return () => window.clearInterval(id);
  }, [endsAt, onEnded]);

  const units: Array<[string, number | undefined]> = [
    [pick("দিন", "Days"), remaining?.days],
    [pick("ঘণ্টা", "Hours"), remaining?.hours],
    [pick("মিনিট", "Minutes"), remaining?.minutes],
    [pick("সেকেন্ড", "Seconds"), remaining?.seconds],
  ];

  return (
    <div role="timer" aria-label={pick("ফ্ল্যাশ সেলের বাকি সময়", "Flash sale time left")} className="flex flex-wrap items-center gap-2">
      {units.map(([label, value]) => (
        <div key={label} className="flex min-w-12 flex-col items-center rounded-xl bg-white/15 px-2.5 py-2 text-white backdrop-blur-sm">
          <span className="text-xl font-bold tabular-nums sm:text-2xl">
            {value === undefined ? "--" : localDigits(String(value).padStart(2, "0"), locale)}
          </span>
          <span className="text-xs text-white/80">{label}</span>
        </div>
      ))}
    </div>
  );
}
