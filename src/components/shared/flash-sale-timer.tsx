"use client";

import { useEffect, useState } from "react";
import { toBengaliDigits } from "@/lib/format";

interface Remaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function getRemaining(target: number, now: number): Remaining {
  const total = Math.max(0, Math.floor((target - now) / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

/** Live countdown. Renders placeholders until mounted to avoid hydration mismatch. */
export function FlashSaleTimer({ endsAt }: { endsAt: string }) {
  const target = new Date(endsAt).getTime();
  const [remaining, setRemaining] = useState<Remaining | null>(null);

  useEffect(() => {
    const tick = () => setRemaining(getRemaining(target, Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [target]);

  const units: Array<[string, number | undefined]> = [
    ["দিন", remaining?.days],
    ["ঘণ্টা", remaining?.hours],
    ["মিনিট", remaining?.minutes],
    ["সেকেন্ড", remaining?.seconds],
  ];

  return (
    <div role="timer" aria-label="ফ্ল্যাশ সেলের বাকি সময়" className="flex items-center gap-2">
      {units.map(([label, value]) => (
        <div key={label} className="flex min-w-14 flex-col items-center rounded-xl bg-white/15 px-2.5 py-2 text-white backdrop-blur-sm">
          <span className="text-xl font-bold tabular-nums sm:text-2xl">
            {value === undefined ? "--" : toBengaliDigits(String(value).padStart(2, "0"))}
          </span>
          <span className="text-[10px] text-white/80">{label}</span>
        </div>
      ))}
    </div>
  );
}
