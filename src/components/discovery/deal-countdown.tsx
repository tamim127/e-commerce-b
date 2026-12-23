"use client";

import { useEffect, useState } from "react";
import { useFlashSaleEnded } from "@/components/home/flash-sale-gate";
import { countdownParts } from "@/lib/discovery";
import { toBengaliDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

const pad = (n: number) => toBengaliDigits(String(n).padStart(2, "0"));

/**
 * Accessible countdown to a real end time (#14). Placeholders until mounted (no hydration mismatch); at zero it
 * stops and tells the surrounding gate, which hides the deal. Screen readers get the end time once instead of a
 * per-second announcement. Swap for A07's flip countdown when it lands (same props).
 */
export function DealCountdown({ endsAt, className }: { endsAt: string; className?: string }) {
  const onEnded = useFlashSaleEnded();
  const [parts, setParts] = useState<ReturnType<typeof countdownParts> | null>(null);

  useEffect(() => {
    const id = window.setInterval(tick, 1000);
    function tick() {
      const next = countdownParts(endsAt, Date.now());
      setParts(next);
      if (next.total <= 0) {
        window.clearInterval(id);
        onEnded();
      }
    }
    tick();
    return () => window.clearInterval(id);
  }, [endsAt, onEnded]);

  const units: Array<[string, number | undefined]> = [
    ["ঘণ্টা", parts ? parts.days * 24 + parts.hours : undefined],
    ["মিনিট", parts?.minutes],
    ["সেকেন্ড", parts?.seconds],
  ];
  // Local time zone only after mount: the server may run in another zone (hydration must match).
  const endLabel = parts ? new Intl.DateTimeFormat("bn-BD", { hour: "numeric", minute: "2-digit", day: "numeric", month: "long" }).format(new Date(endsAt)) : "";

  return (
    <div className={cn("flex items-center gap-1.5", className)} role="timer" aria-label={endLabel ? `ডিল শেষ হবে ${endLabel}` : "ডিলের বাকি সময়"} data-testid="deal-countdown">
      {units.map(([label, value], i) => (
        <div key={label} className="flex items-center gap-1.5" aria-hidden>
          {i > 0 ? <span className="text-lg font-bold text-promo-700/60">:</span> : null}
          <div className="flex min-w-14 flex-col items-center rounded-xl bg-ink-900 px-2 py-1.5 text-white shadow-card">
            <span key={value} className="text-xl leading-tight font-bold tabular-nums motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 motion-safe:duration-300 sm:text-2xl">
              {value === undefined ? "--" : pad(value)}
            </span>
            <span className="text-[11px] text-white/70">{label}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
