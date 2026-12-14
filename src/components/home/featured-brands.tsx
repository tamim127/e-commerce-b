import { BrandCard } from "@/components/shared/brand-card";
import { SectionHeading } from "@/components/shared/section-heading";
import { getFeaturedBrands } from "@/services/catalog.service";

export async function FeaturedBrands() {
  const brands = await getFeaturedBrands();
  return (
    <section id="brands" aria-labelledby="brands-title" className="container-page mt-12 scroll-mt-32">
      <SectionHeading eyebrow="বিশ্বস্ত ব্র্যান্ড" title="ফিচার্ড ব্র্যান্ড" />
      <h2 id="brands-title" className="sr-only">ফিচার্ড ব্র্যান্ড</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {brands.map((brand) => (
          <BrandCard key={brand.id} brand={brand} />
        ))}
      </div>
    </section>
  );
}
