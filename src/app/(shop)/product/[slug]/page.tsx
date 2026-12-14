import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductCard } from "@/components/product/product-card";
import { ProductGallery } from "@/components/product/product-gallery";
import { ProductPurchasePanel } from "@/components/product/product-purchase-panel";
import { ProductReviews } from "@/components/product/product-reviews";
import { ProductSpecs } from "@/components/product/product-specs";
import { RecentlyViewedProducts } from "@/components/product/recently-viewed-products";
import { RecordProductView } from "@/components/product/record-product-view";
import { Breadcrumb, type BreadcrumbItem } from "@/components/shared/breadcrumb";
import { ProductGrid } from "@/components/shared/product-grid";
import { SectionHeading } from "@/components/shared/section-heading";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { SITE_CONFIG } from "@/config/site";
import { brandById } from "@/data/brands";
import { CATEGORIES } from "@/data/categories";
import { formatCount } from "@/lib/format";
import {
  getAllProducts,
  getProductBySlug,
  getProductReviews,
  getRelatedProducts,
} from "@/services/catalog.service";
import { PRODUCTS } from "@/data/products";
import type { Product } from "@/types";

export function generateStaticParams() {
  return PRODUCTS.filter((p) => p.isActive).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "পণ্য পাওয়া যায়নি" };
  const brand = brandById(product.brandId)?.name;
  return {
    title: product.name,
    description: product.description,
    openGraph: { title: product.name, description: product.description, images: product.images },
    ...(brand ? { keywords: [brand, ...product.tags] } : {}),
  };
}

export default async function ProductPage({ params }: PageProps<"/product/[slug]">) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const category = CATEGORIES.find((c) => c.id === product.categoryId);
  const parent = category?.parentId ? CATEGORIES.find((c) => c.id === category.parentId) : undefined;
  const brand = brandById(product.brandId);

  const crumbs: BreadcrumbItem[] = [{ label: "হোম", href: "/" }];
  if (parent) crumbs.push({ label: parent.name, href: `/category/${parent.slug}` });
  if (category) crumbs.push({ label: category.name, href: `/category/${category.slug}` });
  crumbs.push({ label: product.name });

  return (
    <main className="container-page flex-1 py-6 lg:py-8">
      <RecordProductView slug={product.slug} />
      <Breadcrumb items={crumbs} />

      <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-12">
        <ProductGallery images={product.images} alt={product.name} />
        <ProductPurchasePanel product={product} brandName={brand?.name} categoryName={category?.name} />
      </div>

      <ProductJsonLd product={product} brandName={brand?.name} />

      <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-12">
          <section id="description" aria-labelledby="description-title" className="scroll-mt-40">
            <SectionHeading title="পণ্যের বিবরণ" />
            <h2 id="description-title" className="sr-only">পণ্যের বিবরণ</h2>
            <div className="rounded-2xl bg-white p-6 text-[15px] leading-relaxed text-ink-700 shadow-card">
              <p>{product.description}</p>
              {product.tags.length > 0 ? (
                <ul className="mt-4 flex flex-wrap gap-2">
                  {product.tags.map((tag) => (
                    <li key={tag}>
                      <Link href={`/search?q=${encodeURIComponent(tag)}`} className="rounded-full bg-ink-100 px-3 py-1 text-xs font-medium text-ink-700 hover:bg-brand-50 hover:text-brand-700">
                        #{tag}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </section>

          <section id="specifications" aria-labelledby="specs-title" className="scroll-mt-40">
            <SectionHeading title="স্পেসিফিকেশন" />
            <h2 id="specs-title" className="sr-only">স্পেসিফিকেশন</h2>
            <ProductSpecs product={product} brandName={brand?.name} />
          </section>

          <Suspense fallback={<LoadingSkeleton className="h-64 w-full" />}>
            <ReviewsSection product={product} />
          </Suspense>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-40 lg:self-start">
          <div className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card">
            <p className="text-sm font-semibold text-ink-900">এক নজরে</p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-ink-500">ক্যাটাগরি</dt><dd className="text-right font-medium">{category?.name ?? "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink-500">SKU</dt><dd className="font-mono text-xs">{product.variants[0]?.sku ?? product.id.toUpperCase()}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink-500">রিভিউ</dt><dd className="font-medium">{formatCount(product.reviewsCount)}</dd></div>
            </dl>
          </div>
          <div className="rounded-2xl bg-brand-50 p-5 text-sm text-brand-900">
            <p className="font-semibold">প্রশ্ন আছে?</p>
            <p className="mt-1 text-brand-800">{SITE_CONFIG.supportPhone} নম্বরে কল করুন, অথবা <Link href="/contact" className="font-semibold underline underline-offset-4">যোগাযোগ পাতায়</Link> যান।</p>
          </div>
        </aside>
      </div>

      <Suspense fallback={<LoadingSkeleton className="mt-14 h-72 w-full" />}>
        <RelatedSection product={product} />
      </Suspense>

      <Suspense fallback={null}>
        <RecentlyViewedSection currentSlug={product.slug} />
      </Suspense>
    </main>
  );
}

async function ReviewsSection({ product }: { product: Product }) {
  const reviews = await getProductReviews(product.id);
  const average = reviews.length ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : product.rating;
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-40">
      <SectionHeading title="গ্রাহকের রিভিউ" subtitle="ক্রেতাদের অভিজ্ঞতা" />
      <h2 id="reviews-title" className="sr-only">গ্রাহকের রিভিউ</h2>
      <ProductReviews reviews={reviews} average={average} total={product.reviewsCount} />
    </section>
  );
}

async function RelatedSection({ product }: { product: Product }) {
  const related = await getRelatedProducts(product, 5);
  if (related.length === 0) return null;
  return (
    <section aria-labelledby="related-title" className="mt-14">
      <SectionHeading eyebrow="আরও পণ্য" title="এর সাথে মানানসই" />
      <h2 id="related-title" className="sr-only">সম্পর্কিত পণ্য</h2>
      <ProductGrid>
        {related.map((item) => (
          <ProductCard key={item.id} product={item} />
        ))}
      </ProductGrid>
    </section>
  );
}

async function RecentlyViewedSection({ currentSlug }: { currentSlug: string }) {
  const all = await getAllProducts();
  return <RecentlyViewedProducts products={all} currentSlug={currentSlug} />;
}

function ProductJsonLd({ product, brandName }: { product: Product; brandName?: string }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.images,
    sku: product.variants[0]?.sku ?? product.id,
    ...(brandName ? { brand: { "@type": "Brand", name: brandName } } : {}),
    offers: {
      "@type": "Offer",
      priceCurrency: SITE_CONFIG.currencyCode,
      price: product.price,
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
    aggregateRating: product.reviewsCount
      ? { "@type": "AggregateRating", ratingValue: product.rating, reviewCount: product.reviewsCount }
      : undefined,
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}
