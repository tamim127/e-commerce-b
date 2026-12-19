import type { Metadata } from "next";
import { Suspense } from "react";
import { BentoPromos } from "@/components/home/bento-promos";
import { FeaturedBrands } from "@/components/home/featured-brands";
import { FeaturedCategories } from "@/components/home/featured-categories";
import { FlashSaleSection } from "@/components/home/flash-sale-section";
import { HeroSection } from "@/components/home/hero-section";
import { NewsletterForm } from "@/components/home/newsletter-form";
import { ProductShowcase } from "@/components/home/product-showcase";
import { BlockSkeleton, ProductSectionSkeleton } from "@/components/home/section-skeleton";
import { SpecialOffers } from "@/components/home/special-offers";
import { Testimonials } from "@/components/home/testimonials";
import { TrustBar } from "@/components/home/trust-bar";
import { SITE_CONFIG } from "@/config/site";

export const metadata: Metadata = {
  title: "হোম",
  description: SITE_CONFIG.description,
};

export default function HomePage() {
  return (
    <main className="flex-1 pb-4">
      <h1 className="sr-only">{SITE_CONFIG.name} — {SITE_CONFIG.tagline}</h1>
      <Suspense fallback={<div className="h-[38rem] w-full animate-pulse bg-ink-200/60 sm:h-[34rem] lg:h-[36rem]" aria-hidden />}>
        <HeroSection />
      </Suspense>
      <TrustBar />
      <Suspense fallback={<BlockSkeleton className="h-36 w-full" />}>
        <FeaturedCategories />
      </Suspense>
      <Suspense fallback={<ProductSectionSkeleton />}>
        <FlashSaleSection />
      </Suspense>
      <Suspense fallback={<ProductSectionSkeleton count={10} />}>
        <ProductShowcase />
      </Suspense>
      <Suspense fallback={<BlockSkeleton className="h-[30rem] w-full" />}>
        <BentoPromos />
      </Suspense>
      <Suspense fallback={<BlockSkeleton className="h-32 w-full" />}>
        <FeaturedBrands />
      </Suspense>
      <SpecialOffers />
      <Testimonials />
      <NewsletterForm />
    </main>
  );
}
