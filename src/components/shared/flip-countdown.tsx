"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/lib/i18n/use-locale";
import { localDigits } from "./locale-digits";
import type { Bilingual } from "./localized-text";
import { cn } from "@/lib/utils";

export interface FlipCountdownProps {
  /** Real end time of the offer (ISO string, Date or epoch ms). Never a made-up time. */
  endsAt: string | number | Date;
  /** Called once when the countdown reaches zero (e.g. hide the deal or refetch). */
  onExpire?: () => void;
  /** Visible label before the digits, e.g. "অফার শেষ হতে বাকি". Also used in the accessible name. */
  label?: string | Bilingual;
  /** Accessible name only (no visible label), for layouts that show their own heading above the digits. */
  accessibleLabel?: string | Bilingual;
  /** "auto" shows the day unit only while at least one day is left. */
  showDays?: boolean | "auto";
  size?: "sm" | "md" | "lg";
  /** "light" for light backgrounds, "dark" for coloured/dark banners. */
  tone?: "light" | "dark";
  className?: string;
}

interface Parts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  total: number;
}

export function remainingParts(endsAt: number, now: number): Parts {
  const total = Math.max(0, endsAt - now);
  const s = Math.floor(total / 1000);
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60, total };
}

const UNIT_LABELS = {
  days: { bn: "দিন", en: "Days" },
  hours: { bn: "ঘণ্টা", en: "Hours" },
  minutes: { bn: "মিনিট", en: "Minutes" },
  seconds: { bn: "সেকেন্ড", en: "Seconds" },
} as const;

const SIZE = {
  sm: { box: "h-7 w-5 text-sm", colon: "text-sm pt-1", unit: "text-[10px]", gap: "gap-0.5" },
  md: { box: "h-10 w-7 text-xl", colon: "text-xl pt-2", unit: "text-[11px]", gap: "gap-1" },
  lg: { box: "h-14 w-10 text-3xl", colon: "text-3xl pt-2.5", unit: "text-xs", gap: "gap-1" },
} as const;

/**
 * Countdown with flip-card digits (A07 motion pack; used by today's deal). Renders a stable placeholder ("০০")
 * on the server and before hydration, so the size never changes (no layout shift) and no hydration mismatch.
 * Only digits that change animate; with reduced motion they change without the flip.
 * Accessible name: `label` + remaining time, updated once a minute (not every second) to avoid chatter.
 */
export function FlipCountdown({ endsAt, onExpire, label, accessibleLabel, showDays = "auto", size = "md", tone = "light", className }: FlipCountdownProps) {
  const { locale, pick } = useLocale();
  const text = (value: string | Bilingual | undefined) => (typeof value === "string" || value === undefined ? value : pick(value.bn, value.en));
  const labelText = text(label);
  const name = labelText || text(accessibleLabel);
  const end = typeof endsAt === "number" ? endsAt : new Date(endsAt).getTime();
  const [now, setNow] = useState<number | null>(null);
  const expiredRef = useRef(false);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    expiredRef.current = false;
    let timer: number | undefined;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= end) {
        if (!expiredRef.current) {
          expiredRef.current = true;
          onExpireRef.current?.();
        }
        return;
      }
      // Align ticks to the next whole second.
      timer = window.setTimeout(tick, 1000 - (current % 1000) + 5);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [end]);

  const parts = now === null || Number.isNaN(end) ? null : remainingParts(end, now);
  const withDays = showDays === true || (showDays === "auto" && (parts?.days ?? 0) > 0);
  const units = (withDays ? ["days", "hours", "minutes", "seconds"] : ["hours", "minutes", "seconds"]) as (keyof typeof UNIT_LABELS)[];
  const sz = SIZE[size];
  const spoken = parts
    ? `${name ? `${name}: ` : ""}${
        withDays ? `${localDigits(parts.days, locale)} ${pick("দিন", "days")} ` : ""
      }${localDigits(parts.hours, locale)} ${pick("ঘণ্টা", "hours")} ${localDigits(parts.minutes, locale)} ${pick("মিনিট", "minutes")}`
    : name ?? "";
  // Announce at minute granularity only.
  const spokenKey = parts ? Math.floor(parts.total / 60000) : -1;

  return (
    <div className={cn("inline-flex items-center gap-2", className)} data-testid="flip-countdown">
      {labelText ? <span className={cn("text-sm font-medium", tone === "dark" ? "text-white/90" : "text-ink-700")}>{labelText}</span> : null}
      <div role="timer" aria-label={spoken} data-minute={spokenKey} className={cn("flex items-start", sz.gap)}>
        {units.map((unit, index) => (
          <div key={unit} className={cn("flex items-start", sz.gap)}>
            {index > 0 ? (
              <span aria-hidden className={cn("font-bold leading-none", sz.colon, tone === "dark" ? "text-white/80" : "text-ink-500")}>
                :
              </span>
            ) : null}
            <div className="flex flex-col items-center">
              <div className={cn("flex", sz.gap)} aria-hidden>
                {pad(parts?.[unit], locale).map((digit, i) => (
                  <FlipDigit key={i} digit={digit} placeholder={parts === null} className={sz.box} tone={tone} />
                ))}
              </div>
              <span aria-hidden className={cn("mt-0.5", sz.unit, tone === "dark" ? "text-white/80" : "text-ink-500")}>
                {pick(UNIT_LABELS[unit].bn, UNIT_LABELS[unit].en)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function pad(value: number | undefined, locale: "bn" | "en"): string[] {
  return localDigits(String(value ?? 0).padStart(2, "0"), locale).split("");
}

function FlipDigit({ digit, placeholder, className, tone }: { digit: string; placeholder: boolean; className: string; tone: "light" | "dark" }) {
  return (
    <span
      className={cn(
        "kb-flip-digit relative flex items-center justify-center overflow-hidden rounded-md font-bold tabular-nums leading-none",
        tone === "dark" ? "bg-white/15 text-white" : "bg-ink-900 text-white",
        className,
      )}
    >
      {/* Remounting on change restarts the flip animation for this digit only. */}
      <span key={placeholder ? "p" : digit} className={placeholder ? undefined : "kb-flip-in"}>
        {digit}
      </span>
    </span>
  );
}
