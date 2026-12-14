"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { toBengaliDigits } from "@/lib/format";
import type { ProductFacets, ProductQuery } from "@/lib/product-query";
import { FilterPanel } from "./filter-panel";

interface MobileFilterDrawerProps {
  basePath: string;
  query: ProductQuery;
  facets: ProductFacets;
  activeCount: number;
}

/** Bottom drawer holding the same filter form as the desktop sidebar. */
export function MobileFilterDrawer({ basePath, query, facets, activeCount }: MobileFilterDrawerProps) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={<Button variant="outline" className="h-9 gap-2 lg:hidden" />}
      >
        <SlidersHorizontal className="size-4" aria-hidden />
        ফিল্টার
        {activeCount > 0 ? (
          <span className="rounded-full bg-brand-600 px-1.5 text-[11px] leading-5 text-white">{toBengaliDigits(activeCount)}</span>
        ) : null}
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[88vh] overflow-y-auto rounded-t-3xl p-0">
        <SheetHeader className="border-b border-ink-100 p-5">
          <SheetTitle>ফিল্টার</SheetTitle>
          <SheetDescription>আপনার পছন্দ অনুযায়ী পণ্য খুঁজুন</SheetDescription>
        </SheetHeader>
        <div className="p-5">
          <FilterPanel key={`${basePath}?${JSON.stringify(query)}`} basePath={basePath} query={query} facets={facets} onApply={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
