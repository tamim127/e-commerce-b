"use client";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { ProductFacets, ProductQuery } from "@/lib/product-query";
import { FilterPanel } from "./filter-panel";

export interface MobileFilterDrawerProps {
  basePath: string;
  query: ProductQuery;
  facets: ProductFacets;
  activeCount: number;
}

/** Bottom drawer holding the same filter form as the desktop sidebar. */
export function MobileFilterSheet({ basePath, query, facets, open, onOpenChange }: Omit<MobileFilterDrawerProps, "activeCount"> & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const setOpen = onOpenChange;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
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
