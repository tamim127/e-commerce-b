import { ProductImage } from "@/components/shared/product-image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatCount, toBengaliDigits } from "@/lib/format";
import { getHomeShowcase, type ShowcaseKey, type ShowcaseItem } from "@/lib/home-showcase";
import { cn } from "@/lib/utils";

const TILE_COPY: Partial<Record<ShowcaseKey, { eyebrow: string; title: string; background: string }>> = {
  home: { eyebrow: "হোম ও লিভিং", title: "ঘর সাজানোর সংগ্রহ", background: "rgb(239 230 218 / 0.62)" },
  kitchen: { eyebrow: "কিচেন", title: "রান্নাঘরের প্রয়োজনীয় জিনিস", background: "rgb(226 237 230 / 0.62)" },
  sports: { eyebrow: "স্পোর্টস", title: "খেলাধুলা ও ফিটনেস", background: "rgb(227 233 243 / 0.62)" },
  accessories: { eyebrow: "অ্যাক্সেসরিজ", title: "ঘড়ি, সানগ্লাস ও আরও", background: "rgb(243 229 227 / 0.62)" },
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
  return (
    <>
      <p className="text-sm font-medium text-ink-600">{eyebrow}</p>
      <h3 className={cn("mt-1.5 font-bold tracking-tight text-ink-900", size === "lg" ? "text-3xl sm:text-4xl" : "text-xl")}>{title}</h3>
      <p className="mt-1.5 text-sm text-ink-600">
        {formatCount(item.count)}টি পণ্য
        {item.maxDiscount > 0 ? ` · ${toBengaliDigits(item.maxDiscount)}% পর্যন্ত ছাড়` : ""}
      </p>
    </>
  );
}

function Tile({ item, slot }: { item: ShowcaseItem; slot: number }) {
  const copy = TILE_COPY[item.key];
  if (!copy) return null;
  const shape = SHAPE_BY_SLOT[slot] ?? "small";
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
      দেখুন <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden />
    </span>
  );

  if (shape === "wide") {
    return (
      <Link href={item.href} className={cn("group relative grid grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] gap-4 overflow-hidden rounded-3xl border border-white/70 p-6 backdrop-blur-xl sm:p-8", SLOT_CLASSES[slot])} style={{ backgroundColor: copy.background }}>
        <div className="flex flex-col">
          <TileCopy item={item} eyebrow={copy.eyebrow} title={copy.title} size="md" />
          <span className="mt-auto pt-5">{more}</span>
        </div>
        <div className="relative min-h-40">{image("(min-width: 1024px) 18vw, 45vw", "p-1")}</div>
      </Link>
    );
  }

  // Large and small tiles stack: copy first, product photo filling the rest.
  return (
    <Link href={item.href} className={cn("group relative flex flex-col overflow-hidden rounded-3xl border border-white/70 p-6 backdrop-blur-xl sm:p-8", SLOT_CLASSES[slot])} style={{ backgroundColor: copy.background }}>
      <TileCopy item={item} eyebrow={copy.eyebrow} title={copy.title} size={shape === "large" ? "lg" : "md"} />
      <div className={cn("relative my-4 flex-1", shape === "large" ? "min-h-56" : "min-h-32")}>
        {image(shape === "large" ? "(min-width: 1024px) 40vw, 90vw" : "(min-width: 1024px) 18vw, 45vw", shape === "large" ? "p-2" : "p-1")}
      </div>
      {more}
    </Link>
  );
}

export async function BentoPromos() {
  const { bento } = await getHomeShowcase();
  if (bento.length === 0) return null;

  return (
    <section aria-labelledby="bento-title" className="container-page mt-16">
      <h2 id="bento-title" className="mb-5 text-2xl font-bold tracking-tight text-ink-900 sm:text-[1.7rem]">সংগ্রহ ঘুরে দেখুন</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:grid-rows-2">
        {bento.slice(0, 4).map((item, slot) => (
          <Tile key={item.key} item={item} slot={slot} />
        ))}
      </div>
    </section>
  );
}
