"use client";

import { PartyPopper, Truck } from "lucide-react";
import { formatPrice, toBengaliDigits } from "@/lib/format";
import { freeDeliveryProgress } from "@/lib/conversion/free-delivery";
import { festivalStyle } from "@/lib/conversion/festival";
import { cn } from "@/lib/utils";
import { useFeatureSettings } from "./use-feature-settings";

/**
 * "আর ৳X কিনলেই ফ্রি ডেলিভারি" bar (Features v2 #1). Display only: the API decides the real delivery fee at checkout.
 * Hidden when the owner has no free-delivery threshold. Keeps its height while the settings load (no layout shift).
 */
export function FreeDeliveryProgress({ subtotal, className }: { subtotal: number; className?: string }) {
  const { settings, ready } = useFeatureSettings();
  const progress = freeDeliveryProgress(subtotal, settings.freeDeliveryThreshold);

  if (!ready) return <div className={cn("h-[4.25rem] rounded-xl bg-ink-50", className)} aria-hidden />;
  if (progress.state === "off" || progress.state === "empty") return null;

  const unlocked = progress.state === "unlocked";
  const festival = festivalStyle(settings.festivalTheme);
  const fill = unlocked ? undefined : festival?.accent;

  return (
    <div
      data-testid="free-delivery-progress"
      data-state={progress.state}
      className={cn("rounded-xl px-3 py-2.5", unlocked ? "bg-brand-50 text-brand-900" : "bg-promo-50 text-ink-800", className)}
    >
      <p className="flex items-center gap-2 text-sm" aria-live="polite">
        {unlocked ? (
          <PartyPopper className="size-4 shrink-0 text-brand-700 motion-safe:animate-[kb-pop_400ms_ease-out]" aria-hidden />
        ) : (
          <Truck className="size-4 shrink-0 text-promo-700" aria-hidden />
        )}
        {unlocked ? (
          <span>
            <strong className="font-semibold">অভিনন্দন!</strong> আপনার অর্ডারে <strong className="font-semibold text-brand-700">ফ্রি ডেলিভারি</strong> প্রযোজ্য।
          </span>
        ) : (
          <span>
            আর <strong className="font-bold text-promo-700">{formatPrice(progress.remaining)}</strong> কিনলেই{" "}
            <strong className="font-semibold">ফ্রি ডেলিভারি</strong>
          </span>
        )}
      </p>
      <div
        role="progressbar"
        aria-label="ফ্রি ডেলিভারির অগ্রগতি"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        aria-valuetext={unlocked ? "ফ্রি ডেলিভারি পাওয়া গেছে" : `${formatPrice(progress.threshold)} এর মধ্যে ${toBengaliDigits(progress.percent)}% পূর্ণ`}
        className="mt-2 h-2 overflow-hidden rounded-full bg-white/80 ring-1 ring-black/5"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none",
            unlocked ? "bg-brand-600" : "bg-gradient-to-r from-promo-500 to-promo-600",
          )}
          style={{ width: `${Math.max(progress.percent, 4)}%`, ...(fill ? { background: fill } : {}) }}
        />
      </div>
      <style>{`@keyframes kb-pop{0%{transform:scale(.4) rotate(-20deg);opacity:0}70%{transform:scale(1.2) rotate(6deg)}100%{transform:scale(1);opacity:1}}`}</style>
    </div>
  );
}
