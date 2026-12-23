import { Suspense } from "react";
import { getMegaMenuData } from "@/lib/mega-menu";
import { getAllCategories, getTopCategories } from "@/services/catalog.service";
import type { CategoryTree } from "./main-navigation";
import { AnnouncementBar } from "./announcement-bar";
import { HeaderActions } from "./header-actions";
import { Logo } from "./logo";
import { MainNavigation } from "./main-navigation";
import { MobileNavigation } from "./mobile-navigation";
import { SearchBar } from "./search-bar";

/**
 * Placeholder shown only when the header's catalogue data is rendered at request time (the API was unreachable
 * during `next build`, see deferToRequestTime in src/lib/api/catalog.ts). With data at build time nothing suspends
 * and this never appears.
 */
export function SiteHeaderFallback() {
  return (
    <header className="glass-bar sticky top-0 z-50">
      <div className="container-page flex min-h-16 items-center gap-3 py-3 lg:gap-6">
        <Logo priority />
      </div>
    </header>
  );
}

/** Server component: loads the category data once and renders the header shell. */
export async function SiteHeader() {
  const [top, all] = await Promise.all([getTopCategories(), getAllCategories()]);
  const mega = await getMegaMenuData(top);
  const categories: CategoryTree[] = top.map((category) => ({
    ...category,
    children: all.filter((c) => c.parentId === category.id),
  }));

  return (
    <header className="glass-bar sticky top-0 z-50">
      <AnnouncementBar />
      <div className="container-page flex items-center gap-3 py-3 lg:gap-6">
        <MobileNavigation categories={categories} />
        <Logo priority />
        <div className="hidden flex-1 md:block">
          <SearchBar />
        </div>
        <div className="ml-auto hidden items-center md:ml-0 md:flex">
          <HeaderActions />
        </div>
      </div>
      <div className="container-page pb-3 md:hidden">
        <SearchBar />
      </div>
      <div className="hidden border-t border-ink-100 xl:block">
        <div className="container-page">
          <Suspense fallback={<div className="h-10" aria-hidden />}>
            <MainNavigation categories={mega} />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
