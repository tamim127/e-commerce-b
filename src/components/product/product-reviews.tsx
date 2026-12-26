"use client";

import { BadgeCheck, Star } from "lucide-react";
import { RatingStars } from "@/components/shared/rating-stars";
import { formatCount, toBengaliDigits } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import type { Review } from "@/types";

interface ProductReviewsProps {
  reviews: Review[];
  average: number;
  total: number;
}

export function ProductReviews({ reviews, average, total }: ProductReviewsProps) {
  const { locale, pick } = useLocale();
  const digits = (value: string | number) => (locale === "en" ? String(value) : toBengaliDigits(value));
  const fmtCount = (n: number) => (locale === "en" ? new Intl.NumberFormat("en-IN").format(n) : formatCount(n));
  const distribution = [5, 4, 3, 2, 1].map((stars) => {
    const count = reviews.filter((r) => r.rating === stars).length;
    return { stars, count, percent: reviews.length ? Math.round((count / reviews.length) * 100) : 0 };
  });

  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-[220px_minmax(0,1fr)]">
      <div className="rounded-2xl glass p-5 ">
        <p className="text-4xl font-bold text-ink-900">{digits(average.toFixed(1))}</p>
        <RatingStars rating={average} className="mt-2" />
        <p className="mt-1 text-xs text-ink-500">{pick(`${fmtCount(total)} টি রেটিং`, `${fmtCount(total)} ratings`)}</p>
        <ul className="mt-5 space-y-2" aria-label={pick("রেটিং বিতরণ", "Rating breakdown")}>
          {distribution.map((row) => (
            <li key={row.stars} className="flex items-center gap-2 text-xs text-ink-600">
              <span className="flex w-8 items-center gap-0.5">
                {digits(row.stars)} <Star className="size-3 fill-current text-promo-400" aria-hidden />
              </span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100" aria-hidden>
                <span className="block h-full rounded-full bg-promo-400" style={{ width: `${row.percent}%` }} />
              </span>
              <span className="w-8 text-right">{digits(row.percent)}%</span>
            </li>
          ))}
        </ul>
      </div>

      {reviews.length === 0 ? (
        <p className="self-center text-sm text-ink-500">
          {pick("এই পণ্যের এখনো কোনো রিভিউ নেই। প্রথম রিভিউটি আপনিই দিন।", "This product has no reviews yet. Be the first to write one.")}
        </p>
      ) : (
        <ul className="space-y-4">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-2xl glass p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <RatingStars rating={review.rating} />
                <time dateTime={review.createdAt} className="text-xs text-ink-500">
                  {new Date(review.createdAt).toLocaleDateString(locale === "en" ? "en-GB" : "bn-BD", { day: "numeric", month: "long", year: "numeric" })}
                </time>
              </div>
              <h3 className="mt-2 font-semibold text-ink-900">{review.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-700">{review.comment}</p>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-500">
                <span className="font-medium text-ink-700">{review.authorName}</span>
                {review.verifiedPurchase ? (
                  <span className="inline-flex items-center gap-1 text-brand-700">
                    <BadgeCheck className="size-3.5" aria-hidden /> {pick("যাচাইকৃত ক্রেতা", "Verified buyer")}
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
