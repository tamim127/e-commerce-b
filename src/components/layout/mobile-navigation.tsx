"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, Menu, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ACCOUNT_LINKS, UTILITY_LINKS } from "@/config/navigation";
import { SITE_CONFIG } from "@/config/site";
import { cn } from "@/lib/utils";
import type { CategoryTree } from "./main-navigation";

export function MobileNavigation({ categories }: { categories: CategoryTree[] }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button variant="ghost" size="icon-lg" aria-label="মেনু খুলুন" className="lg:hidden" />
        }
      >
        <Menu className="size-6" aria-hidden />
      </SheetTrigger>
      <SheetContent side="left" className="w-[88vw] max-w-sm overflow-y-auto p-0">
        <SheetHeader className="border-b border-ink-100 p-5">
          <SheetTitle className="text-lg font-bold text-brand-700">{SITE_CONFIG.name}</SheetTitle>
          <SheetDescription>ক্যাটাগরি ও অ্যাকাউন্ট</SheetDescription>
        </SheetHeader>

        <div className="p-3">
          <p className="px-3 pt-2 pb-1 text-xs font-semibold text-ink-400 uppercase">ক্যাটাগরি</p>
          <ul>
            {categories.map((category) => {
              const isExpanded = expanded === category.id;
              return (
                <li key={category.id}>
                  <div className="flex items-center">
                    <Link href={`/category/${category.slug}`} onClick={() => setOpen(false)} className="flex-1 rounded-lg px-3 py-3 text-sm font-medium text-ink-800 hover:bg-ink-50">
                      {category.name}
                    </Link>
                    {category.children.length > 0 ? (
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-label={`${category.name} উপ-ক্যাটাগরি`}
                        onClick={() => setExpanded(isExpanded ? null : category.id)}
                        className="rounded-lg p-3 text-ink-400 hover:bg-ink-50"
                      >
                        <ChevronDown className={cn("size-4 transition-transform", isExpanded && "rotate-180")} aria-hidden />
                      </button>
                    ) : null}
                  </div>
                  {isExpanded ? (
                    <ul className="mb-2 ml-4 border-l-2 border-brand-100 pl-3">
                      {category.children.map((child) => (
                        <li key={child.id}>
                          <Link href={`/category/${child.slug}`} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm text-ink-600 hover:bg-brand-50 hover:text-brand-700">
                            {child.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <p className="px-3 pt-5 pb-1 text-xs font-semibold text-ink-400 uppercase">আরও</p>
          <ul>
            {[...UTILITY_LINKS, ...ACCOUNT_LINKS].map((link) => (
              <li key={link.href + link.label}>
                <Link href={link.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-3 text-sm text-ink-700 hover:bg-ink-50">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>

          <a href={`tel:${SITE_CONFIG.supportPhone.replace(/[^+\d]/g, "")}`} className="mt-4 flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800">
            <Phone className="size-4" aria-hidden />
            {SITE_CONFIG.supportPhone}
          </a>
        </div>
      </SheetContent>
    </Sheet>
  );
}
