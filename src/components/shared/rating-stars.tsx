import { Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCount, toBengaliDigits } from "@/lib/format";

interface RatingStarsProps {
  rating: number;
  reviewsCount?: number;
  size?: "sm" | "md";
  className?: string;
}

/** Read-only star rating with an accessible text equivalent. */
export function RatingStars({ rating, reviewsCount, size = "sm", className }: RatingStarsProps) {
  const clamped = Math.max(0, Math.min(5, rating));
  const iconSize = size === "md" ? "size-5" : "size-3.5";

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <div className="flex items-center gap-0.5" role="img" aria-label={`৫ এর মধ্যে ${toBengaliDigits(clamped.toFixed(1))} রেটিং`}>
        {Array.from({ length: 5 }, (_, index) => {
          const fill = Math.max(0, Math.min(1, clamped - index));
          return (
            <span key={index} className="relative inline-block" aria-hidden>
              <Star className={cn(iconSize, "text-ink-200")} fill="currentColor" strokeWidth={0} />
              <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star className={cn(iconSize, "text-promo-400")} fill="currentColor" strokeWidth={0} />
              </span>
            </span>
          );
        })}
      </div>
      {reviewsCount !== undefined ? (
        <span className="text-xs text-ink-500">({formatCount(reviewsCount)})</span>
      ) : null}
    </div>
  );
}
