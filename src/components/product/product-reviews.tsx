import { BadgeCheck, Star } from "lucide-react";
import { RatingStars } from "@/components/shared/rating-stars";
import { formatCount, toBengaliDigits } from "@/lib/format";
import type { Review } from "@/types";

interface ProductReviewsProps {
  reviews: Review[];
  average: number;
  total: number;
}

export function ProductReviews({ reviews, average, total }: ProductReviewsProps) {
  const distribution = [5, 4, 3, 2, 1].map((stars) => {
    const count = reviews.filter((r) => r.rating === stars).length;
    return { stars, count, percent: reviews.length ? Math.round((count / reviews.length) * 100) : 0 };
  });

  return (
    <div className="grid gap-8 md:grid-cols-[220px_minmax(0,1fr)]">
      <div className="rounded-2xl bg-white p-5 shadow-card">
        <p className="text-4xl font-bold text-ink-900">{toBengaliDigits(average.toFixed(1))}</p>
        <RatingStars rating={average} className="mt-2" />
        <p className="mt-1 text-xs text-ink-500">{formatCount(total)} টি রেটিং</p>
        <ul className="mt-5 space-y-2" aria-label="রেটিং বিতরণ">
          {distribution.map((row) => (
            <li key={row.stars} className="flex items-center gap-2 text-xs text-ink-600">
              <span className="flex w-8 items-center gap-0.5">
                {toBengaliDigits(row.stars)} <Star className="size-3 fill-current text-promo-400" aria-hidden />
              </span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100" aria-hidden>
                <span className="block h-full rounded-full bg-promo-400" style={{ width: `${row.percent}%` }} />
              </span>
              <span className="w-8 text-right">{toBengaliDigits(row.percent)}%</span>
            </li>
          ))}
        </ul>
      </div>

      {reviews.length === 0 ? (
        <p className="self-center text-sm text-ink-500">এই পণ্যের এখনো কোনো রিভিউ নেই। প্রথম রিভিউটি আপনিই দিন।</p>
      ) : (
        <ul className="space-y-4">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-2xl border border-ink-100 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <RatingStars rating={review.rating} />
                <time dateTime={review.createdAt} className="text-xs text-ink-500">
                  {new Date(review.createdAt).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" })}
                </time>
              </div>
              <h3 className="mt-2 font-semibold text-ink-900">{review.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-700">{review.comment}</p>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-500">
                <span className="font-medium text-ink-700">{review.authorName}</span>
                {review.verifiedPurchase ? (
                  <span className="inline-flex items-center gap-1 text-brand-700">
                    <BadgeCheck className="size-3.5" aria-hidden /> যাচাইকৃত ক্রেতা
                  </span>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
