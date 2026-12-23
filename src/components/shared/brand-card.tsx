import { ProductImage } from "@/components/shared/product-image";
import Link from "next/link";
import type { Brand } from "@/types";

export function BrandCard({ brand }: { brand: Brand }) {
  return (
    <Link prefetch={false} href={`/search?brand=${brand.slug}`} className="group flex aspect-[2/1] items-center justify-center overflow-hidden rounded-2xl glass p-3 transition duration-300 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card-hover">
      <span className="relative block h-full w-full">
        <ProductImage src={brand.logo} alt={brand.name} fill sizes="(min-width: 768px) 20vw, 45vw" className="object-contain transition duration-300 group-hover:scale-105" />
      </span>
    </Link>
  );
}
