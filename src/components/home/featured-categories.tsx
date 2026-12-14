import { CategoryCard } from "@/components/shared/category-card";
import { SectionHeading } from "@/components/shared/section-heading";
import { getTopCategories } from "@/services/catalog.service";

export async function FeaturedCategories() {
  const categories = await getTopCategories();
  return (
    <section aria-labelledby="featured-categories-title" className="container-page mt-12">
      <SectionHeading eyebrow="ক্যাটাগরি" title="জনপ্রিয় ক্যাটাগরি" subtitle="আপনার প্রয়োজন অনুযায়ী বেছে নিন" />
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-6">
        {categories.slice(0, 6).map((category) => (
          <CategoryCard key={category.id} category={category} />
        ))}
      </div>
    </section>
  );
}
