import { Suspense } from "react";
import { unstable_rethrow } from "next/navigation";
import { getMegaMenuData } from "@/lib/mega-menu";
import { getAllCategories, getTopCategories } from "@/services/catalog.service";
import { getSiteInfo } from "@/services/content.service";
import type { CategoryTree } from "./main-navigation";
import { AnnouncementBar } from "./announcement-bar";
import { HeaderActions } from "./header-actions";
import { LocaleToggle } from "./locale-toggle";
import { Logo } from "./logo";
import { MainNavigation } from "./main-navigation";
import { MobileNavigation } from "./mobile-navigation";
import { SearchBar } from "./search-bar";

/**
 * Minimal header (logo only). Kept for callers that still wrap <SiteHeader> in a Suspense boundary; SiteHeader itself
 * no longer suspends as a whole (see below), so this is normally never shown.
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

/**
 * Category tree for the mobile menu. This promise is handed to a client component (read with use() when the drawer
 * opens), so it must never reject: a rejected promise crosses to the browser as a Server Components error (React #441)
 * and takes the page down to the error boundary. On failure the drawer simply lists no categories.
 */
async function loadCategoryTree(): Promise<CategoryTree[]> {
  try {
    const [top, all] = await Promise.all([getTopCategories(), getAllCategories()]);
    return top.map((category) => ({
      ...category,
      children: all.filter((c) => c.parentId === category.id),
    }));
  } catch (error) {
    unstable_rethrow(error);
    console.error("[header] category tree unavailable; mobile menu shows no categories:", error instanceof Error ? error.message : error);
    return [];
  }
}

/** Support phone for the mobile menu (admin settings in production, SITE_CONFIG in demo). */
async function loadSupportPhone(): Promise<string> {
  return (await getSiteInfo()).supportPhone;
}

/** Desktop category bar with the mega menu (catalogue data). */
async function MainNavigationWithData() {
  const mega = await getMegaMenuData(await getTopCategories());
  return <MainNavigation categories={mega} />;
}

/**
 * Header shell. It is NOT async and must not be wrapped in a <Suspense>: React streams every completed boundary
 * that sits after the first ~12.8 KB of HTML as a hidden segment and reveals it no earlier than 300 ms after the
 * first paint, so a boundary around the whole header made the header (and the hero below it) appear late.
 * Catalogue data never blocks it: the mobile menu gets its category tree as a promise (read only when the drawer
 * opens) and the desktop mega menu has its own boundary. With the API unreachable during `next build`
 * (deferToRequestTime) those parts fill in at request time while the rest of the header stays static.
 */
export function SiteHeader() {
  return (
    <header className="glass-bar sticky top-0 z-50">
      <AnnouncementBar />
      <div className="container-page flex items-center gap-3 py-3 lg:gap-6">
        {/* The menu button renders immediately; the category tree and support phone stream in as promises that only the drawer reads. */}
        <MobileNavigation categories={loadCategoryTree()} supportPhone={loadSupportPhone()} />
        <Logo priority />
        {/* Phones have no header-actions row, so the language switch sits here on small screens. */}
        <div className="ml-auto md:hidden">
          <LocaleToggle />
        </div>
        <div className="hidden min-w-0 flex-1 md:block">
          <SearchBar />
        </div>
        <div className="ml-auto hidden shrink-0 items-center md:ml-0 md:flex">
          <HeaderActions />
        </div>
      </div>
      <div className="container-page pb-3 md:hidden">
        <SearchBar />
      </div>
      <div className="hidden border-t border-ink-100 xl:block">
        <div className="container-page">
          <Suspense fallback={<div className="h-10" aria-hidden />}>
            <MainNavigationWithData />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
