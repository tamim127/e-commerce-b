import type { Metadata } from "next";
import { ProductImage } from "@/components/shared/product-image";
import Link from "next/link";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { formatCount } from "@/lib/format";
import { getAllCategories, getProductsByCategory, getTopCategories } from "@/services/catalog.service";

export const metadata: Metadata = {
  title: "সব ক্যাটাগরি",
  description: "ফ্যাশন, ইলেকট্রনিকস, হোম লিভিং, গ্রোসারি ও আরও সব ক্যাটাগরির পণ্য এক জায়গায় দেখুন।",
};

export default async function CategoriesPage() {
  const [top, all] = await Promise.all([getTopCategories(), getAllCategories()]);
  const counts = await Promise.all(top.map(async (c) => (await getProductsByCategory(c.id)).length));

  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={[{ label: "হোম", href: "/" }, { label: "সব ক্যাটাগরি" }]} />
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink-900">সব ক্যাটাগরি</h1>
      <p className="mt-2 max-w-2xl text-ink-500">আপনার প্রয়োজনীয় পণ্য খুঁজে নিতে ক্যাটাগরি বেছে নিন।</p>

      <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {top.map((category, index) => {
          const subs = all.filter((c) => c.parentId === category.id);
          return (
            <section key={category.id} aria-labelledby={`cat-${category.slug}`} className="flex min-w-0 flex-col rounded-2xl glass p-5 [overflow-wrap:anywhere]">
              <div className="flex items-center gap-4">
                <span className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-white/50 ring-1 ring-ink-200">
                  {/* Photos (API/CDN) fill the tile; the bundled demo icons (local SVG) keep their padding. */}
                  <ProductImage src={category.image} alt="" fill sizes="64px" className={category.image?.startsWith("/") ? "object-contain p-2" : "object-cover"} />
                </span>
                <div className="min-w-0">
                  <h2 id={`cat-${category.slug}`} className="text-lg font-bold text-ink-900">{category.name}</h2>
                  <p className="text-xs text-ink-500">{category.nameEn} · {formatCount(counts[index])}টি পণ্য</p>
                </div>
              </div>
              <p className="mt-3 text-sm text-ink-600">{category.description}</p>
              {subs.length > 0 ? (
                <ul className="mt-4 flex flex-wrap gap-2">
                  {subs.map((sub) => (
                    <li key={sub.id}>
                      <Link href={`/category/${sub.slug}`} className="rounded-full bg-ink-100 px-3 py-1 text-xs font-medium text-ink-700 transition hover:bg-brand-50 hover:text-brand-700">
                        {sub.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Link href={`/category/${category.slug}`} className="mt-auto pt-5 text-sm font-semibold text-brand-700 hover:underline">
                সব দেখুন →
              </Link>
            </section>
          );
        })}
      </div>
    </main>
  );
}
