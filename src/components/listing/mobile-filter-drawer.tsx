"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/lib/i18n/use-locale";
import { localCount } from "@/components/shared/locale-digits";
import type { MobileFilterDrawerProps } from "./mobile-filter-sheet";

// The drawer and its dialog library load the first time the filter button is used (or hovered/focused).
const MobileFilterSheet = dynamic(() => import("./mobile-filter-sheet").then((m) => m.MobileFilterSheet), { ssr: false });

/** Bottom drawer holding the same filter form as the desktop sidebar. */
export function MobileFilterDrawer({ basePath, query, facets, activeCount }: MobileFilterDrawerProps) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const { locale, pick } = useLocale();

  return (
    <>
      <Button
        variant="outline"
        className="h-9 gap-2 lg:hidden"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setLoaded(true);
          setOpen(true);
        }}
        onPointerEnter={() => setLoaded(true)}
        onFocus={() => setLoaded(true)}
      >
        <SlidersHorizontal className="size-4" aria-hidden />
        {pick("ফিল্টার", "Filters")}
        {activeCount > 0 ? <span className="rounded-full bg-brand-600 px-1.5 text-[11px] leading-5 text-white">{localCount(activeCount, locale)}</span> : null}
      </Button>
      {loaded ? <MobileFilterSheet basePath={basePath} query={query} facets={facets} open={open} onOpenChange={setOpen} /> : null}
    </>
  );
}
