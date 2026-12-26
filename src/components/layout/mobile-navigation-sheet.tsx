"use client";

import Link from "next/link";
import { Suspense, use, useState } from "react";
import { ChevronDown, Phone } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ACCOUNT_LINKS, UTILITY_LINKS } from "@/config/navigation";
import { SITE_CONFIG } from "@/config/site";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n/use-locale";
import type { CategoryTree } from "./main-navigation";
import { navLinkLabelEn } from "./nav-labels";

export function MobileNavigationSheet({
  categories,
  supportPhone,
  open,
  onOpenChange,
}: {
  categories: CategoryTree[] | Promise<CategoryTree[]>;
  /** Support phone from getSiteInfo() (admin settings in production); may still be streaming. Defaults to the configured value. */
  supportPhone?: string | Promise<string>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const setOpen = onOpenChange;
  const { pick } = useLocale();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="w-[88vw] max-w-sm overflow-y-auto p-0">
        <SheetHeader className="border-b border-ink-100 p-5">
          <SheetTitle className="text-lg font-bold text-brand-700">{SITE_CONFIG.name}</SheetTitle>
          <SheetDescription>{pick("ক্যাটাগরি ও অ্যাকাউন্ট", "Categories and account")}</SheetDescription>
        </SheetHeader>

        <div className="p-3">
          <p className="px-3 pt-2 pb-1 text-xs font-semibold text-ink-500 uppercase">{pick("ক্যাটাগরি", "Categories")}</p>
          <Suspense fallback={<p className="px-3 py-3 text-sm text-ink-500">{pick("লোড হচ্ছে…", "Loading…")}</p>}>
            <CategoryList categories={categories} onNavigate={() => setOpen(false)} />
          </Suspense>

          <p className="px-3 pt-5 pb-1 text-xs font-semibold text-ink-500 uppercase">{pick("আরও", "More")}</p>
          <ul>
            {[...UTILITY_LINKS, ...ACCOUNT_LINKS].map((link) => (
              <li key={link.href + link.label}>
                <Link prefetch={false} href={link.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-3 text-sm text-ink-700 hover:bg-ink-50">
                  {pick(link.label, navLinkLabelEn(link))}
                </Link>
              </li>
            ))}
          </ul>

          <Suspense fallback={<SupportPhoneLink phone={SITE_CONFIG.supportPhone} />}>
            <SupportPhoneLink phone={supportPhone ?? SITE_CONFIG.supportPhone} />
          </Suspense>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Call link for the support phone (hidden when no number is configured). */
function SupportPhoneLink({ phone }: { phone: string | Promise<string> }) {
  const value = typeof phone === "string" ? phone : use(phone);
  if (!value) return null;
  return (
    <a href={`tel:${value.replace(/[^+\d]/g, "")}`} className="mt-4 flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800">
      <Phone className="size-4" aria-hidden />
      {value}
    </a>
  );
}

/** Category tree; `categories` may still be streaming from the server (a promise), so the menu button never waits for it. */
function CategoryList({ categories, onNavigate }: { categories: CategoryTree[] | Promise<CategoryTree[]>; onNavigate: () => void }) {
  const list = Array.isArray(categories) ? categories : use(categories);
  const { pick } = useLocale();
  const [expanded, setExpanded] = useState<string | null>(null);
  return (
    <ul>
      {list.map((category) => {
        const isExpanded = expanded === category.id;
        return (
          <li key={category.id}>
            <div className="flex items-center">
              <Link prefetch={false} href={`/category/${category.slug}`} onClick={onNavigate} className="flex-1 rounded-lg px-3 py-3 text-sm font-medium text-ink-800 hover:bg-ink-50">
                {pick(category.name, category.nameEn)}
              </Link>
              {category.children.length > 0 ? (
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-label={pick(`${category.name} উপ-ক্যাটাগরি`, `${category.nameEn} subcategories`)}
                  onClick={() => setExpanded(isExpanded ? null : category.id)}
                  className="rounded-lg p-3 text-ink-400 hover:bg-ink-50"
                >
                  <ChevronDown className={cn("size-4 transition-transform", isExpanded && "rotate-180")} aria-hidden />
                </button>
              ) : null}
            </div>
            {isExpanded ? (
              <ul className="mb-2 ml-4 border-l border-ink-200 pl-3">
                {category.children.map((child) => (
                  <li key={child.id}>
                    <Link prefetch={false} href={`/category/${child.slug}`} onClick={onNavigate} className="block rounded-lg px-3 py-2 text-sm text-ink-600 hover:bg-brand-50 hover:text-brand-700">
                      {pick(child.name, child.nameEn)}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
