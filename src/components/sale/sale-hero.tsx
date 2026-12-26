import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { localCount } from "@/components/shared/locale-digits";
import { LocalizedText } from "@/components/shared/localized-text";
import { ProductImage } from "@/components/shared/product-image";
import { formatCount, toBengaliDigits } from "@/lib/format";
import { formatSaleEnd, salePhotos } from "@/lib/sale";
import { getActiveSale } from "@/services/promotions.service";
import { formatSaleEndEn, saleHeadlineEn } from "./sale-copy";
import { SaleConfetti } from "./sale-confetti";
import { SaleCountdown, SaleGate } from "./sale-live";

const TILT = ["-rotate-6", "rotate-3", "-rotate-2"] as const;

/**
 * Home hero of a running store-wide sale (FLASH_SALE campaign). Renders nothing without a real campaign. Every figure is
 * data: the percentage and the "all products" claim come from the API's prices (getActiveSale), the countdown runs to
 * the campaign's endsAt with the server-corrected clock, the photos are the campaign's own products. The HTML may be
 * cached; SaleGate removes the banner in the browser the moment the campaign ends.
 */
export async function SaleHero() {
  const sale = await getActiveSale();
  if (!sale) return null;
  const { headline, summary } = sale;
  const headlineEn = saleHeadlineEn(summary);
  const photos = salePhotos(sale.products, 3);
  const uniform = summary.minPercent === summary.maxPercent;
  const sticker = { bn: `-${toBengaliDigits(summary.maxPercent)}%`, en: `-${summary.maxPercent}%` };
  const subtitle = sale.subtitle ?? sale.title;

  return (
    <SaleGate startsAt={sale.startsAt} endsAt={sale.endsAt}>
      <section
        aria-labelledby="sale-hero-title"
        data-testid="sale-hero"
        className="kb-sale-hero relative isolate overflow-hidden text-white"
      >
        <SaleConfetti />
        <div className="container-page relative grid grid-cols-1 items-center gap-8 py-9 sm:py-12 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12 lg:py-14">
          <div className="min-w-0">
            <p className="inline-flex max-w-full items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-semibold text-amber-100 ring-1 ring-white/25 backdrop-blur-sm">
              <Sparkles className="size-4 shrink-0 text-amber-200" aria-hidden />
              <span className="truncate" data-testid="sale-hero-name">{sale.name}</span>
            </p>

            <h2 id="sale-hero-title" className="mt-4" data-testid="sale-hero-headline">
              <span className="block text-2xl font-bold text-amber-100 sm:text-3xl">
                <LocalizedText bn={headline.lead} en={headlineEn.lead} />
              </span>
              <span className="mt-1 flex flex-wrap items-end gap-x-3 gap-y-1">
                <span className="kb-sale-percent text-[clamp(4.25rem,17vw,8.75rem)] leading-[0.85] font-black tracking-tight text-white">
                  <LocalizedText bn={headline.percent} en={headlineEn.percent} />
                </span>
                <span className="pb-1 text-4xl font-extrabold text-amber-200 sm:pb-2 sm:text-5xl lg:text-6xl">
                  <LocalizedText bn={headline.tail} en={headlineEn.tail} />
                </span>
              </span>
            </h2>

            {subtitle ? <p className="mt-4 max-w-xl text-base text-white/90 sm:text-lg">{subtitle}</p> : null}

            <div className="mt-6 inline-flex max-w-full flex-col gap-2 rounded-2xl bg-black/25 p-3 ring-1 ring-white/15 backdrop-blur-sm sm:p-4">
              <p className="text-sm font-semibold text-white/90">
                <LocalizedText bn="সেল শেষ হতে বাকি" en="Sale ends in" />
              </p>
              <SaleCountdown endsAt={sale.endsAt} accessibleLabel={{ bn: "সেল শেষ হতে বাকি", en: "Sale ends in" }} showDays="auto" size="md" tone="dark" className="sm:hidden" />
              <SaleCountdown endsAt={sale.endsAt} accessibleLabel={{ bn: "সেল শেষ হতে বাকি", en: "Sale ends in" }} showDays="auto" size="lg" tone="dark" className="hidden sm:inline-flex" />
              <p className="text-xs text-white/80">
                <LocalizedText bn={`শেষ হবে ${formatSaleEnd(sale.endsAt)}`} en={`Ends ${formatSaleEndEn(sale.endsAt)}`} />
              </p>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link
                href="/sale"
                prefetch={false}
                data-testid="sale-hero-cta"
                className="group inline-flex min-h-13 items-center gap-2 rounded-xl bg-amber-300 px-7 text-lg font-extrabold text-ink-900 shadow-[0_10px_30px_-8px_rgb(0_0_0/0.5)] transition hover:bg-amber-200 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <LocalizedText bn="সেলের সব পণ্য দেখুন" en="Shop all sale items" />
                <ArrowRight className="size-5 transition group-hover:translate-x-0.5" aria-hidden />
              </Link>
              <p className="text-sm font-medium text-white/90">
                <LocalizedText
                  bn={`${formatCount(summary.productCount)}টি পণ্যে ছাড় চলছে`}
                  en={`Discounts on ${localCount(summary.productCount, "en")} products`}
                />
              </p>
            </div>
          </div>

          {photos.length > 0 ? (
            <div className="relative mx-auto flex h-44 w-full max-w-md items-center justify-center sm:h-64 md:h-80 lg:h-96" aria-hidden>
              <div className="absolute inset-6 rounded-full bg-amber-300/25 blur-3xl" />
              {photos.map((photo, i) => (
                <div
                  key={photo.src}
                  className={[
                    "kb-sale-photo absolute aspect-square overflow-hidden rounded-3xl bg-white p-1.5 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.55)]",
                    TILT[i],
                    i === 0 ? "z-20 w-[46%]" : "z-10 w-[36%]",
                    i === 1 ? "left-[4%] top-[8%]" : i === 2 ? "right-[4%] bottom-[6%]" : "",
                  ].join(" ")}
                  style={{ animationDelay: `${i * 0.6}s` }}
                >
                  <div className="relative size-full overflow-hidden rounded-[1.25rem] bg-ink-50">
                    <ProductImage src={photo.src} alt="" fill sizes="(min-width: 768px) 20vw, 40vw" loading="eager" className="object-cover" fallback={null} />
                  </div>
                </div>
              ))}
              {uniform ? (
                <div className="kb-sale-sticker absolute top-0 right-[10%] z-30 flex size-20 rotate-12 items-center justify-center rounded-full bg-amber-300 text-xl font-black text-ink-900 shadow-lg ring-4 ring-white sm:size-24 sm:text-2xl">
                  <LocalizedText bn={sticker.bn} en={sticker.en} />
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    </SaleGate>
  );
}
