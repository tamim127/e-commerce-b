"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/lib/i18n/use-locale";
import type { CategoryTree } from "./main-navigation";

// The drawer (dialog library included) is only fetched the first time the menu is opened.
const MobileNavigationSheet = dynamic(() => import("./mobile-navigation-sheet").then((m) => m.MobileNavigationSheet), { ssr: false });

export function MobileNavigation({ categories, supportPhone }: { categories: CategoryTree[] | Promise<CategoryTree[]>; supportPhone?: string | Promise<string> }) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const { pick } = useLocale();

  return (
    <>
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label={pick("মেনু খুলুন", "Open menu")}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="xl:hidden"
        onClick={() => {
          setLoaded(true);
          setOpen(true);
        }}
        onPointerEnter={() => setLoaded(true)}
        onFocus={() => setLoaded(true)}
      >
        <Menu className="size-6" aria-hidden />
      </Button>
      {loaded ? <MobileNavigationSheet categories={categories} supportPhone={supportPhone} open={open} onOpenChange={setOpen} /> : null}
    </>
  );
}
