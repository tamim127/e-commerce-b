import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListingSkeleton } from "@/components/listing/listing-skeleton";
import {
  buildFacets,
  getFilterValues,
  parseProductQuery,
  type RawSearchParams,
} from "@/lib/product-query";
import type { Category } from "@/types";
import { getAllCategories, getCategoryBySlug, getProductsByCategory } from "@/services/catalog.service";
import { CategoryListing, CategoryView } from "./category-view";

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

  return (
    <CategoryView
      category={{ name: category.name, slug: category.slug, description: category.description }}
      parent={parent ? { name: parent.name, slug: parent.slug } : undefined}
      subcategories={subcategories.map((s) => ({ name: s.name, slug: s.slug, description: s.description }))}
    >
      <Suspense fallback={<ListingSkeleton />}>
        <CategoryResults category={category} searchParams={searchParams} />
      </Suspense>
    </CategoryView>
  );
}

async function CategoryResults({ category, searchParams }: { category: Category; searchParams: Promise<RawSearchParams> }) {
  const query = parseProductQuery(await searchParams);
  const base = await getProductsByCategory(category.id);
  // Only attributes this category declares as filterable, and that its products actually use.
  const keys = category.filterableAttributes.filter((key) => base.some((p) => getFilterValues(p, key).length > 0));
  const facets = buildFacets(base, keys);

  return <CategoryListing basePath={`/category/${category.slug}`} query={query} baseProducts={base} facets={facets} />;
}
