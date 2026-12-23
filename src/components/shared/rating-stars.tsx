import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { formatCount, toBengaliDigits } from "@/lib/format";

interface RatingStarsProps {
  rating: number;
  reviewsCount?: number;
  size?: "sm" | "md";
  className?: string;
}

/** Whole stars and the filled fraction of the next one, as CSS custom properties for `.rating-stars` (globals.css). */
export function ratingFillVars(rating: number): CSSProperties {
  const clamped = Math.max(0, Math.min(5, Number.isFinite(rating) ? rating : 0));
  const full = Math.floor(clamped);
  const part = Math.round((clamped - full) * 1000) / 1000;
  return { "--rating-full": full, "--rating-part": part } as CSSProperties;
}

/**
 * Read-only star rating with an accessible text equivalent.
 * Drawn by a single masked element (see `.rating-stars` in globals.css) instead of ten SVG icons: identical look,
 * ~30 fewer DOM nodes per rating (product grids render dozens of these).
 */
export function RatingStars({ rating, reviewsCount, size = "sm", className }: RatingStarsProps) {
  const clamped = Math.max(0, Math.min(5, rating));

  return (
    <div className={cn("flex flex-wrap items-center gap-x-1.5", className)}>
      <div
        className={cn("rating-stars", size === "md" && "rating-stars-md")}
        style={ratingFillVars(rating)}
        role="img"
        aria-label={`৫ এর মধ্যে ${toBengaliDigits(clamped.toFixed(1))} রেটিং`}
      />
      {reviewsCount !== undefined ? (
        <span className="text-xs text-ink-500">({formatCount(reviewsCount)})</span>
      ) : null}
    </div>
  );
}
