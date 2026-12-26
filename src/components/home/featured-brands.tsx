import { BrandCard } from "@/components/shared/brand-card";
import { SectionHeading } from "@/components/shared/section-heading";
import { getFeaturedBrands } from "@/services/catalog.service";
import { LocalizedText } from "@/components/shared/localized-text";
import type { Bi } from "@/lib/home-layout";

export async function FeaturedBrands({ heading }: { heading?: Bi | null } = {}) {
  const brands = await getFeaturedBrands();
  return (
    <section id="brands" aria-labelledby="brands-title" className="container-page mt-12 scroll-mt-32">
      <SectionHeading
        eyebrow={<LocalizedText bn="বিশ্বস্ত ব্র্যান্ড" en="Trusted brands" />}
        title={<LocalizedText bn={heading?.bn ?? "ফিচার্ড ব্র্যান্ড"} en={heading?.en ?? "Featured brands"} />}
      />
      <h2 id="brands-title" className="sr-only">
        <LocalizedText bn="ফিচার্ড ব্র্যান্ড" en="Featured brands" />
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {brands.map((brand) => (
          <BrandCard key={brand.id} brand={brand} />
        ))}
      </div>
    </section>
  );
}
