import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductCard } from "@/components/product/product-card";
import { ProductGallery } from "@/components/product/product-gallery";
import { ProductPurchasePanel } from "@/components/product/product-purchase-panel";
import { ProductReviews } from "@/components/product/product-reviews";
import { ProductSpecs } from "@/components/product/product-specs";
import { BoughtTogether } from "@/components/discovery/bought-together";
import { RecentlyViewed } from "@/components/discovery/recently-viewed";
import { RecordProductView } from "@/components/product/record-product-view";
import { Breadcrumb, type BreadcrumbItem } from "@/components/shared/breadcrumb";
import { ProductGrid } from "@/components/shared/product-grid";
import { SectionHeading } from "@/components/shared/section-heading";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { ReviewForm } from "@/components/reviews/review-form";
import { SITE_CONFIG } from "@/config/site";
import { IS_DEMO } from "@/config/app-mode";
import { formatCount } from "@/lib/format";
import { LocalizedText } from "@/components/shared/localized-text";
import {
  getAllCategories,
  getAllProducts,
  getProductBySlug,
  getProductReviews,
  getRelatedProducts,
} from "@/services/catalog.service";
import { getSiteInfo } from "@/services/content.service";
import type { Product } from "@/types";

// Params are awaited before the Suspense boundary on purpose (the 404 decision must be made before streaming), so this route opts out of instant-navigation validation.
export const instant = false;

export async function generateStaticParams() {
  // A backend that is down at build time must not fail the build: pages then render on demand.
  const products = await getAllProducts().catch((error: unknown) => {
    console.error("[product] generateStaticParams: catalogue unavailable at build time:", error instanceof Error ? error.message : error);
    return [];
  });
  // Cache Components requires at least one result; an empty catalogue (production without a backend yet)
  // gets a sentinel slug that resolves to the not-found page.
  if (products.length === 0) return [{ slug: "__empty-catalogue__" }];
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "পণ্য পাওয়া যায়নি" };
  const brand = product.brandName;
  return {
    title: product.name,
    description: product.description,
    openGraph: { type: "website", title: product.name, description: product.description, images: product.images },
    ...(brand ? { keywords: [brand, ...product.tags] } : {}),
  };
}

export default async function ProductPage({ params }: PageProps<"/product/[slug]">) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const [categories, site] = await Promise.all([getAllCategories(), getSiteInfo()]);
  const category = categories.find((c) => c.id === product.categoryId);
  const parent = category?.parentId ? categories.find((c) => c.id === category.parentId) : undefined;
  const brand = { name: product.brandName };

  const crumbs: BreadcrumbItem[] = [{ label: { bn: "হোম", en: "Home" }, href: "/" }];
  if (parent) crumbs.push({ label: parent.name, href: `/category/${parent.slug}` });
  if (category) crumbs.push({ label: category.name, href: `/category/${category.slug}` });
  crumbs.push({ label: product.name });

  return (
    <main className="container-page flex-1 py-6 lg:py-8">
      <RecordProductView slug={product.slug} />
      <Breadcrumb items={crumbs} />

      <div className="mt-5 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-12">
        <ProductGallery images={product.images} alt={product.name} />
        <ProductPurchasePanel product={product} brandName={brand?.name} categoryName={category?.name} />
      </div>

      <ProductJsonLd product={product} brandName={brand?.name} />

      <Suspense fallback={null}>
        <BoughtTogether product={product} />
      </Suspense>

      <div className="mt-14 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-12">
          <section id="description" aria-labelledby="description-title" className="scroll-mt-40">
            <SectionHeading title={<LocalizedText bn="পণ্যের বিবরণ" en="Product description" />} />
            <h2 id="description-title" className="sr-only"><LocalizedText bn="পণ্যের বিবরণ" en="Product description" /></h2>
            <div className="rounded-2xl glass p-6 text-[15px] leading-relaxed text-ink-700 ">
              <p>{product.description}</p>
              {product.tags.length > 0 ? (
                <ul className="mt-4 flex flex-wrap gap-2">
                  {product.tags.map((tag) => (
                    <li key={tag}>
                      <Link prefetch={false} href={`/search?q=${encodeURIComponent(tag)}`} className="rounded-full bg-ink-100 px-3 py-1 text-xs font-medium text-ink-700 hover:bg-brand-50 hover:text-brand-700">
                        #{tag}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </section>

          <section id="specifications" aria-labelledby="specs-title" className="scroll-mt-40">
            <SectionHeading title={<LocalizedText bn="স্পেসিফিকেশন" en="Specifications" />} />
            <h2 id="specs-title" className="sr-only"><LocalizedText bn="স্পেসিফিকেশন" en="Specifications" /></h2>
            <ProductSpecs product={product} brandName={brand?.name} />
          </section>

          <Suspense fallback={<LoadingSkeleton className="h-64 w-full" />}>
            <ReviewsSection product={product} />
          </Suspense>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-40 lg:self-start">
          <div className="rounded-2xl glass p-5 ">
            <p className="text-sm font-semibold text-ink-900"><LocalizedText bn="এক নজরে" en="At a glance" /></p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-ink-500"><LocalizedText bn="ক্যাটাগরি" en="Category" /></dt><dd className="text-right font-medium">{category?.name ?? "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink-500">SKU</dt><dd className="font-mono text-xs">{product.variants[0]?.sku ?? product.id.toUpperCase()}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink-500"><LocalizedText bn="রিভিউ" en="Reviews" /></dt><dd className="font-medium"><LocalizedText bn={formatCount(product.reviewsCount)} en={new Intl.NumberFormat("en-IN").format(product.reviewsCount)} /></dd></div>
            </dl>
          </div>
          <div className="rounded-2xl bg-brand-50 p-5 text-sm text-brand-900">
            <p className="font-semibold"><LocalizedText bn="প্রশ্ন আছে?" en="Questions?" /></p>
            <p className="mt-1 text-brand-800">
              {site.supportPhone ? <LocalizedText bn={`${site.supportPhone} নম্বরে কল করুন, অথবা `} en={`Call ${site.supportPhone} or `} /> : null}
              <Link prefetch={false} href="/contact" className="font-semibold underline underline-offset-4"><LocalizedText bn="যোগাযোগ পাতায়" en="contact us" /></Link>
              <LocalizedText bn=" যান।" en=" for help." />
            </p>
          </div>
        </aside>
      </div>

      <Suspense fallback={<LoadingSkeleton className="mt-14 h-72 w-full" />}>
        <RelatedSection product={product} />
      </Suspense>

      <RecentlyViewed excludeSlug={product.slug} />
    </main>
  );
}

async function ReviewsSection({ product }: { product: Product }) {
  const reviews = await getProductReviews(product.id, product.slug);
  const average = reviews.length ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : product.rating;
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-40">
      <SectionHeading title={<LocalizedText bn="গ্রাহকের রিভিউ" en="Customer reviews" />} subtitle={<LocalizedText bn="ক্রেতাদের অভিজ্ঞতা" en="What shoppers say" />} />
      <h2 id="reviews-title" className="sr-only"><LocalizedText bn="গ্রাহকের রিভিউ" en="Customer reviews" /></h2>
      <ProductReviews reviews={reviews} average={average} total={product.reviewsCount} />
      {IS_DEMO ? null : <ReviewForm productSlug={product.slug} productName={product.name} />}
    </section>
  );
}

async function RelatedSection({ product }: { product: Product }) {
  const related = await getRelatedProducts(product, 5);
  if (related.length === 0) return null;
  return (
    <section aria-labelledby="related-title" className="mt-14">
      <SectionHeading eyebrow={<LocalizedText bn="আরও পণ্য" en="More products" />} title={<LocalizedText bn="এর সাথে মানানসই" en="You may also like" />} />
      <h2 id="related-title" className="sr-only"><LocalizedText bn="সম্পর্কিত পণ্য" en="Related products" /></h2>
      <ProductGrid>
        {related.map((item) => (
          <ProductCard key={item.id} product={item} />
        ))}
      </ProductGrid>
    </section>
  );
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
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
