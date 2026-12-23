"use client";

import Link from "next/link";
import { useRef } from "react";
import { Heart, ShoppingCart, User } from "lucide-react";
import { useBumpOnIncrease } from "@/components/shared/motion/motion";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { useAuthStore } from "@/stores/auth-store";
import { formatCount } from "@/lib/format";
import { selectCartCount, useCartStore } from "@/stores/cart-store";
import { useWishlistStore } from "@/stores/wishlist-store";

/** Account, wishlist and cart shortcuts. Counts come from the persisted stores. */
export function HeaderActions() {
  const hydrated = useIsHydrated();
  const cartCount = useCartStore((s) => selectCartCount(s.items));
  const wishlistCount = useWishlistStore((s) => s.productIds.length);
  const user = useAuthStore((s) => s.user);
  const accountLabel = hydrated && user ? user.fullName.split(" ")[0] : "লগইন";
  const accountHref = hydrated && user ? "/account" : "/login";
  const shownCart = hydrated ? cartCount : 0;
  const shownWishlist = hydrated ? wishlistCount : 0;
  const cartRef = useRef<HTMLAnchorElement>(null);
  const wishlistRef = useRef<HTMLAnchorElement>(null);
  // Badges bounce when a count grows (not on page load); fly-to-cart lands on the cart link (data-cart-target).
  useBumpOnIncrease(cartRef, cartCount, hydrated);
  useBumpOnIncrease(wishlistRef, wishlistCount, hydrated);

  return (
    <nav aria-label="অ্যাকাউন্ট ও কার্ট" className="flex items-center gap-1 sm:gap-2">
      <Link prefetch={false} href={accountHref} className="group hidden flex-col items-center rounded-xl px-3 py-1.5 text-ink-700 transition hover:bg-ink-100 hover:text-brand-700 md:flex">
        <User className="size-5" aria-hidden />
        <span className="mt-0.5 max-w-20 truncate text-[11px] font-medium">{accountLabel}</span>
      </Link>
      <Link prefetch={false} ref={wishlistRef} href="/wishlist" aria-label={`উইশলিস্ট ${formatCount(shownWishlist)} টি পণ্য`} className="relative flex flex-col items-center rounded-xl px-2 py-1.5 text-ink-700 transition hover:bg-ink-100 hover:text-brand-700 sm:px-3">
        <Heart className="size-5" aria-hidden />
        <span className="mt-0.5 hidden text-[11px] font-medium md:block">উইশলিস্ট</span>
        {" "}{shownWishlist > 0 ? <CountBadge count={shownWishlist} /> : null}
      </Link>
      <Link prefetch={false} ref={cartRef} data-cart-target data-testid="cart-link" href="/cart" aria-label={`কার্ট ${formatCount(shownCart)} টি পণ্য`} className="relative flex flex-col items-center rounded-xl px-2 py-1.5 text-ink-700 transition hover:bg-ink-100 hover:text-brand-700 sm:px-3">
        <ShoppingCart className="size-5" aria-hidden />
        <span className="mt-0.5 hidden text-[11px] font-medium md:block">কার্ট</span>
        {" "}{shownCart > 0 ? <CountBadge count={shownCart} /> : null}
      </Link>
    </nav>
  );
}

function CountBadge({ count }: { count: number }) {
  return (
    <span data-count-badge className="absolute top-0 right-0 flex min-w-4 items-center justify-center rounded-full bg-promo-700 px-1 text-[10px] font-bold leading-4 text-white" aria-hidden>
      {formatCount(count)}
    </span>
  );
}
