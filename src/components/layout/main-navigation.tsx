"use client";

import { ProductImage } from "@/components/shared/product-image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, LayoutGrid } from "lucide-react";
import { formatPrice } from "@/lib/format";
import { localCount, localDigits } from "@/components/shared/locale-digits";
import { useLocale } from "@/lib/i18n/use-locale";
import type { MegaCategory } from "@/lib/mega-menu";
import { cn } from "@/lib/utils";
import type { Category } from "@/types";

/** Category with its subcategories, used by the mobile menu. */
export interface CategoryTree extends Category {
  children: Category[];
}

/** True when the element shows a keyboard focus ring (`:focus-visible`); environments without support count as keyboard. */
function isKeyboardFocus(element: Element): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

/** Wait before opening or switching, so the pointer crossing the bar does not flash panels. */
/** Short English labels for the one-line category bar (the full English names are longer than the Bengali ones). */
const SHORT_EN: Record<string, string> = {
  fashion: "Fashion",
  electronics: "Electronics",
  "home-living": "Home & Living",
  "home-decor": "Decor",
  kitchen: "Kitchen",
  beauty: "Beauty",
  grocery: "Grocery",
  sports: "Sports",
  books: "Books",
  "baby-kids": "Baby & Kids",
  gifts: "Gifts",
};

const OPEN_DELAY = 90;
const SWITCH_DELAY = 50;
const CLOSE_DELAY = 200;

/**
 * Desktop category bar with a two-pane mega menu: every category on the left,
 * and the active category's subcategories and top products on the right.
 */
export function MainNavigation({ categories }: { categories: MegaCategory[] }) {
  const [open, setOpen] = useState(false);
  const { locale, pick } = useLocale();
  const [activeId, setActiveId] = useState(categories[0]?.id ?? "");
  const pathname = usePathname();
  const currentSlug = pathname.startsWith("/category/") ? pathname.split("/")[2] : null;
  const isCurrent = (c: MegaCategory) => currentSlug !== null && (c.slug === currentSlug || c.subcategories.some((s) => s.slug === currentSlug));
  const rootRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLUListElement>(null);
  const timer = useRef<number | undefined>(undefined);
  // After a click or a route change the pointer usually rests on the bar: hovering must not re-open the panel over
  // the new page until the pointer actually moves again (FS-007).
  const hoverSuppressed = useRef(false);
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  const clearTimer = () => window.clearTimeout(timer.current);
  const later = (fn: () => void, delay: number) => {
    clearTimer();
    timer.current = window.setTimeout(fn, delay);
  };
  const show = (id: string) => {
    if (hoverSuppressed.current) return;
    later(() => {
      setActiveId(id);
      setOpen(true);
    }, open ? SWITCH_DELAY : OPEN_DELAY);
  };
  const close = () => {
    clearTimer();
    setOpen(false);
  };
  /** Bar link clicked: close, and ignore hover until the pointer moves. */
  const closeAfterNavigation = () => {
    hoverSuppressed.current = true;
    close();
  };
  /** First real pointer movement after a navigation re-enables hover opening. */
  const resumeHover = (id: string) => {
    if (!hoverSuppressed.current) return;
    hoverSuppressed.current = false;
    show(id);
  };

  // Route changed (link, search, back/forward): drop any pending open and suppress hover until the pointer moves.
  const previousPathname = useRef(pathname);
  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    hoverSuppressed.current = true;
    window.clearTimeout(timer.current);
  }, [pathname]);

  // Close on outside click or Escape; never leave a pending timer behind.
  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(timer.current);
    };
  }, []);

  function onRailKeyDown(event: React.KeyboardEvent<HTMLUListElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const links = Array.from(railRef.current?.querySelectorAll<HTMLAnchorElement>("a") ?? []);
    const current = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (current < 0) return;
    event.preventDefault();
    const next = event.key === "ArrowDown" ? (current + 1) % links.length : (current - 1 + links.length) % links.length;
    links[next].focus();
  }

  const active = categories.find((c) => c.id === activeId) ?? categories[0];

  return (
    <nav
      ref={rootRef}
      aria-label={pick("প্রধান নেভিগেশন", "Main navigation")}
      className="relative hidden xl:block"
      onMouseEnter={clearTimer}
      onMouseLeave={() => later(() => setOpen(false), CLOSE_DELAY)}
    >
      <ul className="scrollbar-hide flex flex-nowrap items-center gap-x-1 overflow-x-auto">
        <li>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="mega-panel"
            onClick={() => {
              clearTimer();
              setOpen((value) => !value);
            }}
            className="flex items-center gap-2 whitespace-nowrap rounded-lg bg-brand-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-brand-800"
          >
            <LayoutGrid className="size-4" aria-hidden />
            {pick("সব ক্যাটাগরি", "All categories")}
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
          </button>
        </li>
        {categories.map((category) => (
          <li key={category.id}>
            <Link
              href={`/category/${category.slug}`}
              aria-current={isCurrent(category) ? "page" : undefined}
              onMouseEnter={() => show(category.id)}
              onMouseMove={() => resumeHover(category.id)}
              onClick={closeAfterNavigation}
              onFocus={(event) => {
                // Keyboard focus opens the panel; the focus a mouse click gives the link does not (FS-007).
                if (!isKeyboardFocus(event.currentTarget)) return;
                clearTimer();
                setActiveId(category.id);
                setOpen(true);
              }}
              className={cn(
                "whitespace-nowrap rounded-lg px-2 py-2 text-sm font-medium transition hover:bg-ink-100 hover:text-brand-700",
                open && activeId === category.id ? "bg-ink-100 text-brand-700" : isCurrent(category) ? "bg-brand-50 font-semibold text-brand-800" : "text-ink-700",
              )}
            >
              {pick(category.name, SHORT_EN[category.slug] ?? category.nameEn)}
            </Link>
          </li>
        ))}
      </ul>

      {open && active ? (
        <div id="mega-panel" role="region" aria-label={pick("ক্যাটাগরি মেনু", "Category menu")} className="absolute top-full right-0 left-0 z-40 pt-2 animate-fade-up">
          <div className="grid grid-cols-[17rem_minmax(0,1fr)] overflow-hidden rounded-2xl border border-white bg-white/95 shadow-2xl shadow-ink-900/15 backdrop-blur-2xl">
            <div className="flex max-h-[34rem] flex-col border-r border-ink-200/70 bg-ink-50 p-3">
              <ul ref={railRef} onKeyDown={onRailKeyDown} className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
                {categories.map((category) => {
                  const isActive = category.id === activeId;
                  return (
                    <li key={category.id}>
                      <Link
                        href={`/category/${category.slug}`}
                        aria-current={isActive ? "true" : undefined}
                        onMouseEnter={() => show(category.id)}
                        onFocus={() => setActiveId(category.id)}
                        onClick={close}
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                          isActive ? "bg-white text-brand-800 shadow-card" : "text-ink-700 hover:bg-white/60",
                        )}
                      >
                        <span className="truncate">{pick(category.name, category.nameEn)}</span>
                        <span className="flex shrink-0 items-center gap-1 text-xs text-ink-500">
                          {localCount(category.count, locale)}
                          <ChevronRight className={cn("size-3.5 transition", isActive ? "text-brand-700" : "text-ink-300")} aria-hidden />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <Link href="/categories" onClick={close} className="mt-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-brand-700 hover:bg-white/60">
                {pick("সব ক্যাটাগরি দেখুন →", "View all categories →")}
              </Link>
            </div>

            <div className="min-w-0 p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-ink-500">{active.nameEn}</p>
                  <h3 className="mt-0.5 text-xl font-bold text-ink-900">{pick(active.name, active.nameEn)}</h3>
                  <p className="mt-1 text-sm text-ink-600">{pick(`${localCount(active.count, "bn")}টি পণ্য`, `${localCount(active.count, "en")} products`)}</p>
                </div>
                <Link
                  href={`/category/${active.slug}`}
                  onClick={close}
                  className="shrink-0 rounded-lg border border-ink-200 bg-white px-4 py-2 text-sm font-semibold text-brand-800 transition hover:bg-white"
                >
                  {pick("সব পণ্য দেখুন →", "View all products →")}
                </Link>
              </div>

              {active.subcategories.length > 0 ? (
                <ul className="mt-4 flex flex-wrap gap-2" aria-label={pick("উপ-ক্যাটাগরি", "Subcategories")}>
                  {active.subcategories.map((sub) => (
                    <li key={sub.id}>
                      <Link
                        href={`/category/${sub.slug}`}
                        onClick={close}
                        className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 py-1.5 text-sm text-ink-800 transition hover:border-brand-300 hover:bg-white hover:text-brand-700"
                      >
                        {pick(sub.name, sub.nameEn || sub.name)}
                        <span className="text-xs text-ink-500">{localCount(sub.count, locale)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}

              {active.products.length > 0 ? (
                <div className="mt-5">
                  <p className="mb-3 text-sm font-semibold text-ink-900">{pick("জনপ্রিয় পণ্য", "Popular products")}</p>
                  <ul className="grid grid-cols-4 gap-4 2xl:grid-cols-5">
                    {active.products.map((product, index) => (
                      <li key={product.slug} className={cn(index === 4 && "hidden 2xl:block")}>
                        <Link
                          href={`/product/${product.slug}`}
                          onClick={close}
                          className="group block rounded-xl border border-ink-200/70 bg-white p-2.5 transition hover:border-brand-300 hover:bg-white"
                        >
                          <span className="relative block aspect-square overflow-hidden rounded-lg bg-ink-50">
                            <ProductImage src={product.image} alt="" fill sizes="180px" className="object-contain p-3 transition duration-500 group-hover:scale-105" />
                            {product.discount > 0 ? (
                              <span className="absolute top-1.5 left-1.5 rounded bg-promo-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                -{localDigits(product.discount, locale)}%
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-2 line-clamp-2 block min-h-9 text-[13px] leading-snug font-medium text-ink-800 group-hover:text-brand-700">{product.name}</span>
                          <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
                            <span className="text-sm font-bold text-ink-900">{formatPrice(product.price)}</span>
                            {product.compareAtPrice ? <span className="text-[11px] text-ink-500 line-through">{formatPrice(product.compareAtPrice)}</span> : null}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-8 rounded-xl border border-dashed border-ink-300 bg-white/50 px-5 py-8 text-center text-sm text-ink-600">
                  {pick("এই ক্যাটাগরিতে এখনো কোনো পণ্য নেই। শিগগিরই নতুন পণ্য আসছে।", "No products in this category yet. New arrivals are on the way.")}
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </nav>
  );
}
