import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumb, type BreadcrumbItem } from "@/components/shared/breadcrumb";
import { ProductListing } from "@/components/listing/product-listing";
import { ListingSkeleton } from "@/components/listing/listing-skeleton";
import {
  buildFacets,
  getFilterValues,
  parseProductQuery,
  type RawSearchParams,
} from "@/lib/product-query";
import type { Category } from "@/types";
import { getAllCategories, getCategoryBySlug, getProductsByCategory } from "@/services/catalog.service";

// Params are awaited before the Suspense boundary on purpose (the 404 decision must be made before streaming), so this route opts out of instant-navigation validation.
export const instant = false;

export async function generateStaticParams() {
  // A backend that is down at build time must not fail the build: pages then render on demand.
  const categories = await getAllCategories().catch((error: unknown) => {
    console.error("[category] generateStaticParams: categories unavailable at build time:", error instanceof Error ? error.message : error);
    return [];
  });
  // Cache Components requires at least one result; the sentinel resolves to the not-found page.
  if (categories.length === 0) return [{ slug: "__no-categories__" }];
  return categories.map((category) => ({ slug: category.slug }));
}

export async function generateMetadata({ params }: PageProps<"/category/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "ক্যাটাগরি পাওয়া যায়নি" };
  return { title: category.name, description: category.description };
}

export default async function CategoryPage({ params, searchParams }: PageProps<"/category/[slug]">) {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();

  const all = await getAllCategories();
  const parent = category.parentId ? all.find((c) => c.id === category.parentId) : undefined;
  const subcategories = all.filter((c) => c.parentId === category.id);

  const crumbs: BreadcrumbItem[] = [{ label: "হোম", href: "/" }, { label: "সব ক্যাটাগরি", href: "/categories" }];
  if (parent) crumbs.push({ label: parent.name, href: `/category/${parent.slug}` });
  crumbs.push({ label: category.name });

  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={crumbs} />
      <header className="mt-3 mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-ink-900">{category.name}</h1>
        <p className="mt-2 max-w-2xl text-ink-500">{category.description}</p>
        {subcategories.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="উপ-ক্যাটাগরি">
            {subcategories.map((sub) => (
              <li key={sub.id}>
                <Link href={`/category/${sub.slug}`} className="rounded-full border border-ink-200 bg-white/70 px-3 py-1.5 text-sm text-ink-700 transition hover:border-brand-400 hover:text-brand-700">
                  {sub.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </header>

      <Suspense fallback={<ListingSkeleton />}>
        <CategoryResults category={category} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function CategoryResults({ category, searchParams }: { category: Category; searchParams: Promise<RawSearchParams> }) {
  const query = parseProductQuery(await searchParams);
  const base = await getProductsByCategory(category.id);
  // Only attributes this category declares as filterable, and that its products actually use.
  const keys = category.filterableAttributes.filter((key) => base.some((p) => getFilterValues(p, key).length > 0));
  const facets = buildFacets(base, keys);

  return (
    <ProductListing
      basePath={`/category/${category.slug}`}
      query={query}
      baseProducts={base}
      facets={facets}
      emptyTitle="এই ক্যাটাগরিতে এখনো পণ্য নেই"
      emptyDescription="শীঘ্রই নতুন পণ্য যুক্ত হবে। অন্য ক্যাটাগরি দেখতে পারেন।"
      emptyAction={<Link href="/categories" className="text-sm font-semibold text-brand-700 hover:underline">সব ক্যাটাগরি দেখুন</Link>}
    />
  );
}
