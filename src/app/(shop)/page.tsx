import type { Metadata } from "next";
import { Suspense } from "react";
import { FeaturedBrands } from "@/components/home/featured-brands";
import { FeaturedCategories } from "@/components/home/featured-categories";
import { FlashSaleSection } from "@/components/home/flash-sale-section";
import { HeroBanner } from "@/components/home/hero-banner";
import { HomeLifestyleBanner } from "@/components/home/promo-banner";
import { NewsletterForm } from "@/components/home/newsletter-form";
import { ProductSection } from "@/components/home/product-section";
import { ProductSectionSkeleton, BlockSkeleton } from "@/components/home/section-skeleton";
import { SpecialOffers } from "@/components/home/special-offers";
import { Testimonials } from "@/components/home/testimonials";
import { SITE_CONFIG } from "@/config/site";

export const metadata: Metadata = {
  title: "হোম",
  description: SITE_CONFIG.description,
};

export default function HomePage() {
  return (
    <main className="flex-1 pb-4">
      <HeroBanner />
      <Suspense fallback={<BlockSkeleton className="h-36 w-full" />}>
        <FeaturedCategories />
      </Suspense>
      <Suspense fallback={<ProductSectionSkeleton />}>
        <FlashSaleSection />
      </Suspense>
      <Suspense fallback={<ProductSectionSkeleton />}>
        <ProductSection id="trending" eyebrow="ট্রেন্ডিং" title="এখন ট্রেন্ডিং" subtitle="সবচেয়ে বেশি আলোচিত পণ্য" collection="trending" limit={10} />
      </Suspense>
      <Suspense fallback={<ProductSectionSkeleton />}>
        <ProductSection id="best-selling" eyebrow="বেস্ট সেলার" title="সর্বাধিক বিক্রিত" collection="bestSelling" limit={5} />
      </Suspense>
      <Suspense fallback={<ProductSectionSkeleton />}>
        <ProductSection id="new-arrivals" eyebrow="নতুন এসেছে" title="নতুন পণ্য" collection="newArrivals" limit={5} />
      </Suspense>
      <Suspense fallback={<BlockSkeleton className="h-32 w-full" />}>
        <FeaturedBrands />
      </Suspense>
      <HomeLifestyleBanner />
      <SpecialOffers />
      <Testimonials />
      <NewsletterForm />
    </main>
  );
}
