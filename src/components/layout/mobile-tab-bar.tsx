"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef } from "react";
import { Home, LayoutGrid, Search, ShoppingCart, User } from "lucide-react";
import { useBumpOnIncrease } from "@/components/shared/motion/motion";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { localCount } from "@/components/shared/locale-digits";
import { useLocale } from "@/lib/i18n/use-locale";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import { selectCartCount, useCartStore } from "@/stores/cart-store";

/** Screens where the bar would compete with a page's own bottom action bar or a focused form. */
export const MOBILE_TAB_BAR_HIDDEN_ON = ["/product/", "/checkout", "/login", "/register", "/forgot-password"];

/** App-style bottom navigation for phones. Hidden from `md` up, where the header carries these links. */
export function MobileTabBar() {
  const pathname = usePathname();
  const { locale, pick } = useLocale();
  const hydrated = useIsHydrated();
  const cartCount = useCartStore((s) => selectCartCount(s.items));
  const user = useAuthStore((s) => s.user);
  const cartRef = useRef<HTMLAnchorElement>(null);
  useBumpOnIncrease(cartRef, cartCount, hydrated);

  if (MOBILE_TAB_BAR_HIDDEN_ON.some((prefix) => pathname.startsWith(prefix))) return null;

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const cart = hydrated ? cartCount : 0;
  const accountHref = hydrated && user ? "/account" : "/login";

  return (
    <nav
      aria-label={pick("মোবাইল নেভিগেশন", "Mobile navigation")}
      className="glass-bar fixed inset-x-0 bottom-0 z-50 border-t border-ink-200/60 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-end px-2">
        <Tab href="/" label={pick("হোম", "Home")} icon={Home} active={isActive("/")} />
        <Tab href="/categories" label={pick("ক্যাটাগরি", "Categories")} icon={LayoutGrid} active={isActive("/categories") || isActive("/category")} />
        <li className="flex justify-center">
          <Link
            prefetch={false}
            href="/cart"
            ref={cartRef}
            data-cart-target
            aria-label={pick(`কার্ট, ${localCount(cart, "bn")}টি পণ্য`, `Cart, ${localCount(cart, "en")} products`)}
            aria-current={isActive("/cart") ? "page" : undefined}
            className={cn(
              "relative -mt-5 flex size-14 items-center justify-center rounded-full bg-brand-600 text-white shadow-float ring-4 ring-white/80 transition active:scale-95",
              isActive("/cart") && "bg-brand-700",
            )}
          >
            <ShoppingCart className="size-6" aria-hidden />
            {cart > 0 ? (
              <span data-count-badge className="absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full bg-promo-700 px-1 text-[11px] leading-5 font-bold text-white ring-2 ring-white" aria-hidden>
                {localCount(cart, locale)}
              </span>
            ) : null}
          </Link>
        </li>
        <SearchTab />
        <Tab href={accountHref} label={hydrated && user ? pick("অ্যাকাউন্ট", "Account") : pick("লগইন", "Log in")} icon={User} active={isActive("/account") || isActive("/login")} />
      </ul>
    </nav>
  );
}

function Tab({
  href,
  label,
  icon: Icon,
  active,
  badge = 0,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
  badge?: number;
}) {
  const { locale } = useLocale();
  return (
    <li>
      <Link
        prefetch={false}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn("relative flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition active:scale-95", active ? "text-brand-700" : "text-ink-500")}
      >
        <span className={cn("relative flex h-7 w-12 max-w-full items-center justify-center rounded-full transition", active && "bg-brand-100")}>
          <Icon className="size-[22px]" aria-hidden />
          {badge > 0 ? (
            <span className="absolute top-0 right-1 flex min-w-4 items-center justify-center rounded-full bg-promo-700 px-1 text-[10px] leading-4 font-bold text-white" aria-hidden>
              {localCount(badge, locale)}
            </span>
          ) : null}
        </span>
        {label}
      </Link>
    </li>
  );
}

/**
 * Features v2 #4: the Search tab focuses the search box that is on screen (the header's mobile row) and only
 * navigates to /search when none is visible. The wishlist moved to the mobile menu and account pages.
 */
function SearchTab() {
  const { pick } = useLocale();
  const router = useRouter();
  function openSearch() {
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('[data-testid="search-input"]'));
    const visible = inputs.find((input) => input.offsetParent !== null);
    if (visible) {
      visible.scrollIntoView({ block: "center", behavior: "smooth" });
      visible.focus();
    } else {
      router.push("/search");
    }
  }
  return (
    <li>
      <button
        type="button"
        data-testid="mobile-tab-search"
        onClick={openSearch}
        className="relative flex h-16 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-ink-500 transition active:scale-95"
      >
        <span className="relative flex h-7 w-12 max-w-full items-center justify-center rounded-full">
          <Search className="size-[22px]" aria-hidden />
        </span>
        {pick("খুঁজুন", "Search")}
      </button>
    </li>
  );
}
