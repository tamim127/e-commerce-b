"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { JsonLd } from "@/components/seo/json-ld";
import { SITE_CONFIG } from "@/config/site";
import { useLocale } from "@/lib/i18n/use-locale";
import type { Bilingual } from "./localized-text";

export interface BreadcrumbItem {
  label: string | Bilingual;
  href?: string;
}

export function Breadcrumb({ items }: { items: BreadcrumbItem[] }) {
  const { pick } = useLocale();
  const absolute = (href: string) => `${SITE_CONFIG.url}${href}`;
  const rows = items.map((item) => ({ ...item, label: typeof item.label === "string" ? item.label : pick(item.label.bn, item.label.en) }));
  return (
    <nav aria-label={pick("ব্রেডক্রাম্ব", "Breadcrumb")} className="text-sm text-ink-500">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: rows.map((item, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: item.label,
            ...(item.href ? { item: absolute(item.href) } : {}),
          })),
        }}
      />
      <ol className="flex flex-wrap items-center gap-1.5">
        {rows.map((item, index) => {
          const isLast = index === rows.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1.5">
              {index > 0 ? <ChevronRight className="size-3.5 text-ink-300" aria-hidden /> : null}
              {item.href && !isLast ? (
                <Link href={item.href} className="inline-block py-1 transition hover:text-brand-700">
                  {item.label}
                </Link>
              ) : (
                <span aria-current={isLast ? "page" : undefined} className={isLast ? "font-medium text-ink-800" : undefined}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
