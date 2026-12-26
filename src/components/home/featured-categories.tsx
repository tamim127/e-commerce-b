import { ProductImage } from "@/components/shared/product-image";
import Link from "next/link";
import { SectionHeading } from "@/components/shared/section-heading";
import { getTopCategories } from "@/services/catalog.service";
import { LocalizedText } from "@/components/shared/localized-text";
import type { Bi } from "@/lib/home-layout";

/** Every top-level category: a swipeable rail on phones, one row on wide screens. */
export async function FeaturedCategories({ heading }: { heading?: Bi | null } = {}) {
  const categories = await getTopCategories();
  return (
    <section aria-labelledby="featured-categories-title" className="container-page mt-14">
      <SectionHeading
        title={<LocalizedText bn={heading?.bn ?? "ক্যাটাগরি অনুযায়ী কেনাকাটা"} en={heading?.en ?? "Shop by category"} />}
        action={
          <Link href="/categories" className="text-sm font-semibold text-brand-700 hover:underline">
            <LocalizedText bn="সব ক্যাটাগরি →" en="All categories →" />
          </Link>
        }
      />
      <h2 id="featured-categories-title" className="sr-only">
        <LocalizedText bn="ক্যাটাগরি" en="Categories" />
      </h2>
      <ul className="scrollbar-hide -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 xl:mx-0 xl:grid xl:grid-cols-11 xl:gap-4 xl:overflow-visible xl:px-0">
        {categories.map((category) => (
          <li key={category.id} className="w-28 shrink-0 snap-start xl:w-auto">
            <Link prefetch={false} href={`/category/${category.slug}`} className="group flex flex-col items-center gap-2.5 text-center">
              <span className="relative block aspect-square w-full overflow-hidden rounded-2xl glass transition group-hover:border-brand-300 group-hover:shadow-card-hover">
                <ProductImage src={category.image} alt="" fill sizes="(min-width: 1280px) 10vw, 112px" className={`${category.image?.startsWith("/") ? "object-contain p-3" : "object-cover"} transition duration-500 group-hover:scale-105`} />
              </span>
              <span className="line-clamp-2 text-[13px] leading-snug font-medium text-ink-800 group-hover:text-brand-700"><LocalizedText bn={category.name} en={category.nameEn || category.name} /></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
