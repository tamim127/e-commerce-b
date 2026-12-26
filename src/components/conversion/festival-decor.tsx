"use client";

import { FestivalThemeAttribute } from "@/components/shared/motion/festival-theme";
import { festivalStyle } from "@/lib/conversion/festival";
import type { FestivalTheme } from "@/lib/api/features-a12";
import { cn } from "@/lib/utils";

const PENNANT_COUNT = 40;

/**
 * Festival decoration (Features v2 #8): a thin bunting strip along the top edge and, in winter, a few falling flakes.
 * Fixed and pointer-free, so switching the theme never shifts the layout. Sets `<html data-festival>` for the
 * colour tokens (globals.css). Decorative only: aria-hidden, reduced motion stops the flakes.
 */
export function FestivalDecor({ theme }: { theme: FestivalTheme }) {
  const style = festivalStyle(theme);
  return (
    <>
      <FestivalThemeAttribute theme={theme} />
      {style ? (
        <div aria-hidden data-testid="festival-decor" data-festival={style.theme} className="pointer-events-none fixed inset-x-0 top-0 z-[60]">
          <div className="flex h-3 overflow-hidden">
            {Array.from({ length: PENNANT_COUNT }, (_, index) => (
              <span
                key={index}
                className="h-full w-7 shrink-0"
                style={{ background: style.pennants[index % style.pennants.length], clipPath: "polygon(0 0, 100% 0, 50% 100%)" }}
              />
            ))}
          </div>
          {style.theme === "winter" ? <Snow /> : null}
        </div>
      ) : null}
    </>
  );
}

const FLAKES = [
  { left: "6%", delay: "0s", duration: "11s", size: "text-xs" },
  { left: "18%", delay: "3s", duration: "13s", size: "text-sm" },
  { left: "31%", delay: "1.5s", duration: "10s", size: "text-[10px]" },
  { left: "44%", delay: "5s", duration: "14s", size: "text-xs" },
  { left: "57%", delay: "2s", duration: "12s", size: "text-sm" },
  { left: "70%", delay: "6.5s", duration: "11.5s", size: "text-[10px]" },
  { left: "83%", delay: "4s", duration: "13.5s", size: "text-xs" },
  { left: "93%", delay: "0.8s", duration: "10.5s", size: "text-sm" },
];

function Snow() {
  return (
    <div className={cn("pointer-events-none fixed inset-0 z-[55] overflow-hidden text-[#1e5aa8]/60")}>
      {FLAKES.map((flake, index) => (
        <span
          key={index}
          className={cn("absolute -top-4 select-none motion-safe:animate-[kb-snow_linear_infinite]", flake.size)}
          style={{ left: flake.left, animationDelay: flake.delay, animationDuration: flake.duration }}
        >
          ❄
        </span>
      ))}
      <style>{`@keyframes kb-snow{from{transform:translateY(0)}to{transform:translateY(105vh)}}`}</style>
    </div>
  );
}
