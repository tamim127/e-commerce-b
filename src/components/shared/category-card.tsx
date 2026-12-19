import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { Category } from "@/types";
import { cn } from "@/lib/utils";

export function CategoryCard({ category, className }: { category: Category; className?: string }) {
  return (
    <Link href={`/category/${category.slug}`} className={cn("group flex flex-col items-center gap-3 rounded-2xl glass p-4 text-center transition duration-300 hover:-translate-y-0.5 hover:shadow-card-hover", className)}>
      <span className="relative size-20 overflow-hidden rounded-full bg-white/50 ring-1 ring-ink-200 transition group-hover:ring-brand-300 sm:size-24">
        <Image src={category.image} alt="" fill sizes="96px" className="object-contain p-3 transition duration-500 group-hover:scale-105" />
      </span>
      <span className="flex items-center gap-1 text-sm font-semibold text-ink-800 group-hover:text-brand-700">
        {category.name}
        <ArrowUpRight className="size-3.5 opacity-0 transition group-hover:opacity-100" aria-hidden />
      </span>
    </Link>
  );
}
