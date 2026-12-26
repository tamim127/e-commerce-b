"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale } from "@/lib/i18n/use-locale";
import { localDigits } from "@/components/shared/locale-digits";
import { hrefWith, type ProductQuery } from "@/lib/product-query";
import { cn } from "@/lib/utils";

/** Numbers to show: always first and last, plus a window around the current page. */
function pageWindow(current: number, total: number): Array<number | "…"> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: Array<number | "…"> = [1];
  if (current > 3) pages.push("…");
  for (let p = Math.max(2, current - 1); p <= Math.min(total - 1, current + 1); p++) pages.push(p);
  if (current < total - 2) pages.push("…");
  pages.push(total);
  return pages;
}

const navClass = "inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-lg border border-ink-200 bg-white/70 px-3 text-sm font-medium text-ink-700 transition hover:border-brand-400 hover:text-brand-700";

export function Pagination({ basePath, query, totalPages }: { basePath: string; query: ProductQuery; totalPages: number }) {
  const { locale, pick } = useLocale();
  if (totalPages <= 1) return null;
  const current = query.page;
  const link = (page: number) => hrefWith(basePath, { ...query, page });

  return (
    <nav aria-label={pick("পৃষ্ঠা নম্বর", "Page numbers")} className="mt-10 flex flex-wrap items-center justify-center gap-1.5">
      {current > 1 ? (
        <Link href={link(current - 1)} className={navClass} rel="prev">
          <ChevronLeft className="size-4" aria-hidden /> {pick("আগের", "Previous")}
        </Link>
      ) : (
        <span className={cn(navClass, "pointer-events-none opacity-40")} aria-disabled="true">
          <ChevronLeft className="size-4" aria-hidden /> {pick("আগের", "Previous")}
        </span>
      )}
      {pageWindow(current, totalPages).map((item, index) =>
        item === "…" ? (
          <span key={`gap-${index}`} className="px-2 text-ink-400" aria-hidden>…</span>
        ) : (
          <Link
            key={item}
            href={link(item)}
            aria-current={item === current ? "page" : undefined}
            aria-label={pick(`পৃষ্ঠা ${localDigits(item, "bn")}`, `Page ${localDigits(item, "en")}`)}
            className={cn(navClass, item === current && "border-brand-600 bg-brand-600 text-white hover:border-brand-600 hover:text-white")}
          >
            {localDigits(item, locale)}
          </Link>
        ),
      )}
      {current < totalPages ? (
        <Link href={link(current + 1)} className={navClass} rel="next">
          {pick("পরের", "Next")} <ChevronRight className="size-4" aria-hidden />
        </Link>
      ) : (
        <span className={cn(navClass, "pointer-events-none opacity-40")} aria-disabled="true">
          {pick("পরের", "Next")} <ChevronRight className="size-4" aria-hidden />
        </span>
      )}
    </nav>
  );
}
