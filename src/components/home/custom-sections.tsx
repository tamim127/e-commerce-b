import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/product/product-card";
import { ProductGrid } from "@/components/shared/product-grid";
import { ProductImage } from "@/components/shared/product-image";
import { SectionHeading } from "@/components/shared/section-heading";
import { LocalizedText } from "@/components/shared/localized-text";
import type { HomeBlock } from "@/lib/home-layout";
import { cn } from "@/lib/utils";
import { getAllCategories, getAllProducts, getTopCategories } from "@/services/catalog.service";
import type { Product } from "@/types";

type Products = Extract<HomeBlock, { kind: "products" }>;
type Categories = Extract<HomeBlock, { kind: "categories" }>;
type Text = Extract<HomeBlock, { kind: "text" }>;
type Promo = Extract<HomeBlock, { kind: "promo" }>;

const discountOf = (p: Product) => {
  const was = p.sale ? p.sale.listPrice : p.compareAtPrice;
  return was && was > p.price ? (was - p.price) / was : 0;
};

/** Products for an owner-made list, chosen the same way the admin form describes the sources. */
async function productsFor(block: Products): Promise<Product[]> {
  const all = await getAllProducts();
  switch (block.source) {
    case "manual": {
      const byId = new Map(all.map((p) => [p.id, p]));
      return (block.productIds ?? []).flatMap((id) => byId.get(id) ?? []);
    }
    case "category": {
      const cats = await getAllCategories();
      const root = cats.find((c) => c.slug === block.categorySlug);
      if (!root) return [];
      const ids = new Set([root.id, ...cats.filter((c) => c.parentId === root.id).map((c) => c.id)]);
      return all.filter((p) => ids.has(p.categoryId));
    }
    case "new":
      return [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case "bestseller":
      return [...all].sort((a, b) => b.reviewsCount - a.reviewsCount || b.rating - a.rating);
    case "deals":
      return all.filter((p) => discountOf(p) > 0).sort((a, b) => discountOf(b) - discountOf(a));
    case "featured":
    default:
      return [...all].filter((p) => p.isFeatured).sort((a, b) => b.rating - a.rating);
  }
}

export async function HomeProductList({ block }: { block: Products }) {
  const products = (await productsFor(block)).slice(0, block.limit);
  if (products.length === 0) return null;
  const href = block.source === "category" && block.categorySlug ? `/category/${block.categorySlug}` : block.source === "deals" ? "/sale" : "/search?q=";
  return (
    <section aria-labelledby={`home-${block.id}`} className="container-page mt-14">
      <SectionHeading
        title={
          <span id={`home-${block.id}`}>
            <LocalizedText bn={block.title.bn} en={block.title.en} />
          </span>
        }
        subtitle={block.subtitle ? <LocalizedText bn={block.subtitle.bn} en={block.subtitle.en} /> : undefined}
        action={
          <Link prefetch={false} href={href} className="text-sm font-semibold text-brand-700 hover:underline">
            <LocalizedText bn="সব দেখুন →" en="See all →" />
          </Link>
        }
      />
      <ProductGrid rail>
        {products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </ProductGrid>
    </section>
  );
}

export async function HomeCategoryGrid({ block }: { block: Categories }) {
  const [top, all] = await Promise.all([getTopCategories(), getAllCategories()]);
  const chosen = block.categorySlugs?.length
    ? block.categorySlugs.flatMap((slug) => all.find((c) => c.slug === slug) ?? [])
    : top;
  const list = chosen.slice(0, block.limit);
  if (list.length === 0) return null;
  return (
    <section aria-labelledby={`home-${block.id}`} className="container-page mt-14">
      <SectionHeading
        title={
          <span id={`home-${block.id}`}>
            <LocalizedText bn={block.title.bn} en={block.title.en} />
          </span>
        }
        subtitle={block.subtitle ? <LocalizedText bn={block.subtitle.bn} en={block.subtitle.en} /> : undefined}
      />
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {list.map((c) => (
          <li key={c.id}>
            <Link prefetch={false} href={`/category/${c.slug}`} className="group flex flex-col items-center gap-2 text-center">
              <span className="relative block aspect-square w-full overflow-hidden rounded-2xl glass transition group-hover:shadow-card-hover">
                <ProductImage src={c.image} alt="" fill sizes="(min-width: 1024px) 15vw, 30vw" className="object-cover transition duration-500 group-hover:scale-105" />
              </span>
              <span className="line-clamp-2 text-[13px] font-medium text-ink-800 group-hover:text-brand-700">
                <LocalizedText bn={c.name} en={c.nameEn || c.name} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Owner text block: paragraphs separated by blank lines (plain text, never HTML). */
export function HomeRichText({ block }: { block: Text }) {
  const paras = (s: string) => s.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return (
    <section aria-labelledby={`home-${block.id}`} className="container-page mt-14">
      <div className="mx-auto max-w-3xl rounded-3xl glass p-6 sm:p-10">
        {block.title.bn ? (
          <h2 id={`home-${block.id}`} className="text-2xl font-bold text-ink-900">
            <LocalizedText bn={block.title.bn} en={block.title.en} />
          </h2>
        ) : null}
        <div className="mt-3 space-y-3 text-base leading-relaxed whitespace-pre-line text-ink-700">
          {paras(block.body.bn).map((p, i) => (
            <p key={i}>
              <LocalizedText bn={p} en={paras(block.body.en)[i] ?? p} />
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Wide promotional banner made in the homepage builder. */
export function HomePromoBanner({ block }: { block: Promo }) {
  const dark = block.theme === "dark";
  const inner = (
    <div className="group relative isolate overflow-hidden rounded-3xl">
      <picture>
        {block.mobileImageUrl ? <source media="(max-width: 639px)" srcSet={block.mobileImageUrl} /> : null}
        <img src={block.imageUrl} alt={block.heading ? "" : block.alt} loading="lazy" decoding="async" className="absolute inset-0 -z-10 size-full object-cover transition duration-700 group-hover:scale-[1.03]" />
      </picture>
      {block.heading || block.text || block.cta ? (
        <div aria-hidden className={cn("absolute inset-0 -z-10", dark ? "bg-gradient-to-r from-black/70 via-black/35 to-transparent" : "bg-gradient-to-r from-white/85 via-white/50 to-transparent")} />
      ) : null}
      <div className={cn("flex min-h-56 flex-col justify-center p-6 sm:min-h-72 sm:p-10", block.align === "center" && "items-center text-center", dark ? "text-white" : "text-ink-900")}>
        <div className="max-w-xl">
          {block.heading ? (
            <h2 className="text-2xl leading-tight font-bold sm:text-4xl">
              <LocalizedText bn={block.heading.bn} en={block.heading.en} />
            </h2>
          ) : null}
          {block.text ? (
            <p className={cn("mt-3 text-sm sm:text-base", dark ? "text-white/85" : "text-ink-700")}>
              <LocalizedText bn={block.text.bn} en={block.text.en} />
            </p>
          ) : null}
          {block.cta && block.linkUrl ? (
            <span className={cn("mt-5 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold shadow", dark ? "bg-white text-ink-900" : "bg-ink-900 text-white")}>
              <LocalizedText bn={block.cta.bn} en={block.cta.en} /> <ArrowRight className="size-4" aria-hidden />
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
  return (
    <section className="container-page mt-14">
      {block.linkUrl ? (
        <Link prefetch={false} href={block.linkUrl} className="block rounded-3xl outline-none focus-visible:ring-3 focus-visible:ring-brand-400">
          {inner}
        </Link>
      ) : (
        inner
      )}
    </section>
  );
}
