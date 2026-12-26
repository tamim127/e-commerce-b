"use client";

import Link from "next/link";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { ProductListing } from "@/components/listing/product-listing";
import type { ProductFacets, ProductQuery } from "@/lib/product-query";
import type { Product } from "@/types";
import { useLocale } from "@/lib/i18n/use-locale";

interface CategoryLite {
  name: string;
  slug: string;
  description: string;
}

/** Category page header (breadcrumb, title, sub-categories). The product results are passed as children. */
export function CategoryView({
  category,
  parent,
  subcategories,
  children,
}: {
  category: CategoryLite;
  parent?: { name: string; slug: string };
  subcategories: CategoryLite[];
  children: React.ReactNode;
}) {
  const { pick } = useLocale();
  const crumbs = [
    { label: pick("হোম", "Home"), href: "/" },
    { label: pick("সব ক্যাটাগরি", "All categories"), href: "/categories" },
    ...(parent ? [{ label: parent.name, href: `/category/${parent.slug}` }] : []),
    { label: category.name },
  ];
  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={crumbs} />
      <header className="mt-3 mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-ink-900">{category.name}</h1>
        <p className="mt-2 max-w-2xl text-ink-500">{category.description}</p>
        {subcategories.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label={pick("উপ-ক্যাটাগরি", "Sub-categories")}>
            {subcategories.map((sub) => (
              <li key={sub.slug}>
                <Link href={`/category/${sub.slug}`} className="rounded-full border border-ink-200 bg-white/70 px-3 py-1.5 text-sm text-ink-700 transition hover:border-brand-400 hover:text-brand-700">
                  {sub.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </header>
      {children}
    </main>
  );
}

/** Product grid for a category, with the empty state in the chosen language. */
export function CategoryListing({
  basePath,
  query,
  baseProducts,
  facets,
}: {
  basePath: string;
  query: ProductQuery;
  baseProducts: Product[];
  facets: ProductFacets;
}) {
  const { pick } = useLocale();
  return (
    <ProductListing
      basePath={basePath}
      query={query}
      baseProducts={baseProducts}
      facets={facets}
      emptyTitle={pick("এই ক্যাটাগরিতে এখনো পণ্য নেই", "No products in this category yet")}
      emptyDescription={pick("শীঘ্রই নতুন পণ্য যুক্ত হবে। অন্য ক্যাটাগরি দেখতে পারেন।", "New products will be added soon. You can browse other categories in the meantime.")}
      emptyAction={<Link href="/categories" className="text-sm font-semibold text-brand-700 hover:underline">{pick("সব ক্যাটাগরি দেখুন", "Browse all categories")}</Link>}
    />
  );
}
