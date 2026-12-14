import { getTopCategories, getAllCategories } from "@/services/catalog.service";
import type { CategoryTree } from "./main-navigation";
import { AnnouncementBar } from "./announcement-bar";
import { HeaderActions } from "./header-actions";
import { Logo } from "./logo";
import { MainNavigation } from "./main-navigation";
import { MobileNavigation } from "./mobile-navigation";
import { SearchBar } from "./search-bar";

/** Server component: loads the category tree once and renders the header shell. */
export async function SiteHeader() {
  const [top, all] = await Promise.all([getTopCategories(), getAllCategories()]);
  const categories: CategoryTree[] = top.map((category) => ({
    ...category,
    children: all.filter((c) => c.parentId === category.id),
  }));

  return (
    <header className="sticky top-0 z-50 border-b border-ink-100 bg-white/95 backdrop-blur supports-backdrop-filter:bg-white/80">
      <AnnouncementBar />
      <div className="container-page flex items-center gap-3 py-3 lg:gap-6">
        <MobileNavigation categories={categories} />
        <Logo />
        <div className="hidden flex-1 md:block">
          <SearchBar />
        </div>
        <div className="ml-auto flex items-center md:ml-0">
          <HeaderActions />
        </div>
      </div>
      <div className="container-page pb-3 md:hidden">
        <SearchBar />
      </div>
      <div className="hidden border-t border-ink-100 lg:block">
        <div className="container-page">
          <MainNavigation categories={categories} />
        </div>
      </div>
    </header>
  );
}
