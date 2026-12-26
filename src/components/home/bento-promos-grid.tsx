"use client";

import { ProductImage } from "@/components/shared/product-image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatCount, toBengaliDigits } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import type { ShowcaseKey, ShowcaseItem } from "@/lib/home-showcase";
import { cn } from "@/lib/utils";

const TILE_COPY: Partial<Record<ShowcaseKey, { eyebrow: { bn: string; en: string }; title: { bn: string; en: string }; background: string }>> = {
  home: { eyebrow: { bn: "হোম ও লিভিং", en: "Home & living" }, title: { bn: "ঘর সাজানোর সংগ্রহ", en: "Home decor picks" }, background: "rgb(239 230 218 / 0.62)" },
  kitchen: { eyebrow: { bn: "কিচেন", en: "Kitchen" }, title: { bn: "রান্নাঘরের প্রয়োজনীয় জিনিস", en: "Kitchen essentials" }, background: "rgb(226 237 230 / 0.62)" },
  sports: { eyebrow: { bn: "স্পোর্টস", en: "Sports" }, title: { bn: "খেলাধুলা ও ফিটনেস", en: "Sports & fitness" }, background: "rgb(227 233 243 / 0.62)" },
  accessories: { eyebrow: { bn: "অ্যাক্সেসরিজ", en: "Accessories" }, title: { bn: "ঘড়ি, সানগ্লাস ও আরও", en: "Watches, sunglasses & more" }, background: "rgb(243 229 227 / 0.62)" },
};

/** Layout slot per tile position: one large, one wide, two small. */
const SLOT_CLASSES = [
  "lg:col-span-2 lg:row-span-2 min-h-96",
  "lg:col-span-2 min-h-60",
  "min-h-72",
  "min-h-72",
];

type TileShape = "large" | "wide" | "small";

const SHAPE_BY_SLOT: TileShape[] = ["large", "wide", "small", "small"];

function TileCopy({ item, eyebrow, title, size }: { item: ShowcaseItem; eyebrow: string; title: string; size: "lg" | "md" }) {
  const { locale, pick } = useLocale();
  const count = locale === "en" ? new Intl.NumberFormat("en-IN").format(item.count) : formatCount(item.count);
  const discount = locale === "en" ? String(item.maxDiscount) : toBengaliDigits(item.maxDiscount);
  return (
    <>
      <p className="text-sm font-medium text-ink-600">{eyebrow}</p>
      <h3 className={cn("mt-1.5 font-bold tracking-tight text-ink-900", size === "lg" ? "text-3xl sm:text-4xl" : "text-xl")}>{title}</h3>
      <p className="mt-1.5 text-sm text-ink-600">
        {pick(`${count}টি পণ্য`, `${count} products`)}
        {item.maxDiscount > 0 ? pick(` · ${discount}% পর্যন্ত ছাড়`, ` · Up to ${discount}% off`) : ""}
      </p>
    </>
  );
}

function Tile({ item, slot }: { item: ShowcaseItem; slot: number }) {
  const { pick } = useLocale();
  const copy = TILE_COPY[item.key];
  if (!copy) return null;
  const shape = SHAPE_BY_SLOT[slot] ?? "small";
  const eyebrow = pick(copy.eyebrow.bn, copy.eyebrow.en);
  const title = pick(copy.title.bn, copy.title.en);
  const image = (sizes: string, padding: string) => (
    <ProductImage
      src={item.product.images[0]}
      alt=""
      fill
      sizes={sizes}
      className={cn("object-contain drop-shadow-[0_18px_24px_rgba(0,0,0,0.18)] transition duration-500 group-hover:scale-105", padding)}
    />
  );
  const more = (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-900">
      {pick("দেখুন", "Shop now")} <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden />
    </span>
  );

  if (shape === "wide") {
    return (
      <Link href={item.href} className={cn("group relative grid grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] gap-4 overflow-hidden rounded-3xl border border-white/70 p-6 backdrop-blur-xl sm:p-8", SLOT_CLASSES[slot])} style={{ backgroundColor: copy.background }}>
        <div className="flex flex-col">
          <TileCopy item={item} eyebrow={eyebrow} title={title} size="md" />
          <span className="mt-auto pt-5">{more}</span>
        </div>
        <div className="relative min-h-40">{image("(min-width: 1024px) 18vw, 45vw", "p-1")}</div>
      </Link>
    );
  }

  // Large and small tiles stack: copy first, product photo filling the rest.
  return (
    <Link href={item.href} className={cn("group relative flex flex-col overflow-hidden rounded-3xl border border-white/70 p-6 backdrop-blur-xl sm:p-8", SLOT_CLASSES[slot])} style={{ backgroundColor: copy.background }}>
      <TileCopy item={item} eyebrow={eyebrow} title={title} size={shape === "large" ? "lg" : "md"} />
      <div className={cn("relative my-4 flex-1", shape === "large" ? "min-h-56" : "min-h-32")}>
        {image(shape === "large" ? "(min-width: 1024px) 40vw, 90vw" : "(min-width: 1024px) 18vw, 45vw", shape === "large" ? "p-2" : "p-1")}
      </div>
      {more}
    </Link>
  );
}

export function BentoPromosGrid({ bento }: { bento: ShowcaseItem[] }) {
  const { pick } = useLocale();
  return (
    <section aria-labelledby="bento-title" className="container-page mt-16">
      <h2 id="bento-title" className="mb-5 text-2xl font-bold tracking-tight text-ink-900 sm:text-[1.7rem]">{pick("সংগ্রহ ঘুরে দেখুন", "Browse our collections")}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:grid-rows-2">
        {bento.slice(0, 4).map((item, slot) => (
          <Tile key={item.key} item={item} slot={slot} />
        ))}
      </div>
    </section>
  );
}
