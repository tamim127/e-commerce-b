import Link from "next/link";
import { ProductCard } from "@/components/product/product-card";
import { ProductGrid } from "@/components/shared/product-grid";
import { SectionHeading } from "@/components/shared/section-heading";
import { getProductCollection, type ProductCollection } from "@/services/catalog.service";

interface ProductSectionProps {
  id: string;
  title: string;
  subtitle?: string;
  eyebrow?: string;
  collection: ProductCollection;
  limit?: number;
}

/** Loads a named product collection and renders it as a grid section. */
export async function ProductSection({ id, title, subtitle, eyebrow, collection, limit = 5 }: ProductSectionProps) {
  const products = await getProductCollection(collection, limit);
  if (products.length === 0) return null;

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="container-page mt-12 scroll-mt-32">
      <SectionHeading
        eyebrow={eyebrow}
        title={title}
        subtitle={subtitle}
        action={
          <Link href="/categories" className="text-sm font-semibold text-brand-700 hover:underline">
            সব দেখুন →
          </Link>
        }
      />
      <h2 id={`${id}-title`} className="sr-only">{title}</h2>
      <ProductGrid>
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </ProductGrid>
    </section>
  );
}
