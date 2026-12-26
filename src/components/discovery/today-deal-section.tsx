import Link from "next/link";
import { FlashSaleGate } from "@/components/home/flash-sale-gate";
import { LocalizedText } from "@/components/shared/localized-text";
import { ProductImage } from "@/components/shared/product-image";
import { getTodayDeal } from "@/lib/api/features-a13";
import { discountPercent, formatPrice, toBengaliDigits } from "@/lib/format";
import { DealCountdown } from "./deal-countdown";

/**
 * Today's deal (#14). Server decision from `GET /deals/today` (A14): the deal price is enforced by the server in
 * cart, quote and order; this panel only displays it. Hidden when there is no deal, when the deal is sold out
 * (stockLeft = 0), or once the real end time passes (FlashSaleGate + DealCountdown).
 */
export async function TodayDealSection() {
  const deal = await getTodayDeal();
  if (!deal || deal.stockLeft === 0) return null;

  const { product } = deal;
  const percent = discountPercent(deal.dealPrice, deal.regularPrice);
  const saving = Math.max(0, deal.regularPrice - deal.dealPrice);
  const image = product.images[0];
  const savingText = formatPrice(saving);
  const savingTextEn = formatPrice(saving, { bengaliDigits: false });

  return (
    <FlashSaleGate startsAt={deal.startsAt ?? undefined} endsAt={deal.endsAt}>
      <section id="today-deal" aria-labelledby="today-deal-title" className="container-page mt-16 scroll-mt-32">
        <div className="grid grid-cols-1 gap-6 overflow-hidden rounded-3xl glass p-5 sm:p-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-center">
          <div className="relative aspect-square w-full max-w-sm overflow-hidden rounded-2xl bg-white/60 md:mx-0 md:justify-self-start">
            <ProductImage
              src={image}
              alt={product.name}
              fill
              sizes="(min-width: 768px) 40vw, 90vw"
              className="object-contain p-4"
            />
          </div>

          <div className="min-w-0">
            <p className="eyebrow text-promo-700">
              <LocalizedText bn="আজকের ডিল" en="Today's deal" />
            </p>
            <h2 id="today-deal-title" className="mt-2 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
              {product.name}
            </h2>

            <div className="mt-4 flex flex-wrap items-baseline gap-3">
              <p className="text-3xl font-bold text-promo-700 tabular-nums" data-testid="deal-price">
                {formatPrice(deal.dealPrice)}
              </p>
              <p className="text-base text-ink-500 line-through tabular-nums">{formatPrice(deal.regularPrice)}</p>
              {percent > 0 ? (
                <span className="rounded-full bg-promo-100 px-2.5 py-1 text-xs font-bold text-promo-800">
                  <LocalizedText bn={`${toBengaliDigits(percent)}% ছাড়`} en={`${percent}% off`} />
                </span>
              ) : null}
            </div>
            {saving > 0 ? (
              <p className="mt-2 text-sm font-medium text-ink-700">
                <LocalizedText bn={`আপনি বাঁচাচ্ছেন ${savingText}`} en={`You save ${savingTextEn}`} />
              </p>
            ) : null}
            {deal.stockLeft !== null ? (
              <p className="mt-2 text-sm text-ink-600">
                <LocalizedText
                  bn={`এই দামে বাকি আছে ${toBengaliDigits(deal.stockLeft)}টি`}
                  en={`${deal.stockLeft} left at this price`}
                />
              </p>
            ) : null}

            <div className="mt-5">
              <p className="mb-2 text-sm font-semibold text-ink-700">
                <LocalizedText bn="ডিল শেষ হতে বাকি" en="Deal ends in" />
              </p>
              <DealCountdown endsAt={deal.endsAt} />
            </div>

            <Link
              href={`/product/${product.slug}`}
              prefetch={false}
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-700 px-6 text-base font-bold text-white shadow-card transition hover:bg-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            >
              <LocalizedText bn="ডিলটি দেখুন" en="View deal" />
            </Link>
          </div>
        </div>
      </section>
    </FlashSaleGate>
  );
}
