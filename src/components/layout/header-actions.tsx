"use client";

import Link from "next/link";
import { useRef } from "react";
import { Heart, ShoppingCart, User } from "lucide-react";
import { useBumpOnIncrease } from "@/components/shared/motion/motion";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { useAuthStore } from "@/stores/auth-store";
import { localCount } from "@/components/shared/locale-digits";
import { selectCartCount, useCartStore } from "@/stores/cart-store";
import { useWishlistStore } from "@/stores/wishlist-store";
import { useLocale } from "@/lib/i18n/use-locale";
import { LocaleToggle } from "./locale-toggle";

/** Account, wishlist and cart shortcuts. Counts come from the persisted stores. */
export function HeaderActions() {
  const hydrated = useIsHydrated();
  const cartCount = useCartStore((s) => selectCartCount(s.items));
  const wishlistCount = useWishlistStore((s) => s.productIds.length);
  const user = useAuthStore((s) => s.user);
  const { t, locale } = useLocale();
  const accountLabel = hydrated && user ? user.fullName.split(" ")[0] : t("nav.login");
  const accountHref = hydrated && user ? "/account" : "/login";
  const shownCart = hydrated ? cartCount : 0;
  const shownWishlist = hydrated ? wishlistCount : 0;
  const cartRef = useRef<HTMLAnchorElement>(null);
  const wishlistRef = useRef<HTMLAnchorElement>(null);
  // Badges bounce when a count grows (not on page load); fly-to-cart lands on the cart link (data-cart-target).
  useBumpOnIncrease(cartRef, cartCount, hydrated);
  useBumpOnIncrease(wishlistRef, wishlistCount, hydrated);

  return (
    <nav aria-label={t("nav.account")} className="flex items-center gap-1 sm:gap-2">
      <Link prefetch={false} href={accountHref} className="group hidden flex-col items-center rounded-xl px-3 py-1.5 text-ink-700 transition hover:bg-ink-100 hover:text-brand-700 md:flex">
        <User className="size-5" aria-hidden />
        <span className="mt-0.5 max-w-20 truncate text-[11px] font-medium">{accountLabel}</span>
      </Link>
      <Link prefetch={false} ref={wishlistRef} href="/wishlist" aria-label={t("nav.wishlistCount", { count: localCount(shownWishlist, locale) })} className="relative flex flex-col items-center rounded-xl px-2 py-1.5 text-ink-700 transition hover:bg-ink-100 hover:text-brand-700 sm:px-3">
        <Heart className="size-5" aria-hidden />
        <span className="mt-0.5 hidden text-[11px] font-medium md:block">{t("nav.wishlist")}</span>
        {" "}{shownWishlist > 0 ? <CountBadge count={shownWishlist} locale={locale} /> : null}
      </Link>
      <Link prefetch={false} ref={cartRef} data-cart-target data-testid="cart-link" href="/cart" aria-label={t("nav.cartCount", { count: localCount(shownCart, locale) })} className="relative flex flex-col items-center rounded-xl px-2 py-1.5 text-ink-700 transition hover:bg-ink-100 hover:text-brand-700 sm:px-3">
        <ShoppingCart className="size-5" aria-hidden />
        <span className="mt-0.5 hidden text-[11px] font-medium md:block">{t("nav.cart")}</span>
        {" "}{shownCart > 0 ? <CountBadge count={shownCart} locale={locale} /> : null}
      </Link>
      <LocaleToggle />
    </nav>
  );
}

function CountBadge({ count, locale }: { count: number; locale: "bn" | "en" }) {
  return (
    <span data-count-badge className="absolute top-0 right-0 flex min-w-4 items-center justify-center rounded-full bg-promo-700 px-1 text-[10px] font-bold leading-4 text-white" aria-hidden>
      {localCount(count, locale)}
    </span>
  );
}
