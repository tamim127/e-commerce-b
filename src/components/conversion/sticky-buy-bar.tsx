"use client";

import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { ListChecks, ShoppingBag, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/components/shared/product-image";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { formatPrice } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import { cn } from "@/lib/utils";
import { useBottomBarStore } from "./bottom-bar-store";

const DESKTOP = "(min-width: 768px)";
function subscribeDesktop(callback: () => void) {
  const media = window.matchMedia(DESKTOP);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
const useIsDesktop = () => useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP).matches, () => false);

export interface StickyBuyBarProps {
  /** The page's own buy buttons: the bar shows while they are out of view. */
  targetRef: RefObject<HTMLElement | null>;
  name: string;
  image?: string;
  price: number;
  compareAtPrice?: number;
  /** Selected variant label, e.g. "লাল / M". */
  variantLabel?: string;
  outOfStock: boolean;
  /** Product has options and the current selection does not resolve to a variant yet. */
  incomplete: boolean;
  onAdd: () => void;
  onBuy: () => void;
}

/**
 * Sticky "কার্টে যোগ / এখনই কিনুন" bar (Features v2 #5). Phones: shown whenever the main buttons are off screen
 * (above or below). Desktop: shown after scrolling past them, hidden over the footer. Uses the same handlers as the
 * main buttons, so variant selection and stock rules are identical.
 */
export function StickyBuyBar({ targetRef, name, image, price, compareAtPrice, variantLabel, outOfStock, incomplete, onAdd, onBuy }: StickyBuyBarProps) {
  const reduced = useReducedMotion();
  const { locale, pick } = useLocale();
  const money = (amount: number) => formatPrice(amount, { bengaliDigits: locale === "en" ? false : undefined });
  const setBuyBarVisible = useBottomBarStore((s) => s.setBuyBarVisible);
  // null until the observer reports: the bar never flashes in before the first measurement.
  const [target, setTarget] = useState<{ inView: boolean; above: boolean } | null>(null);
  const [footerInView, setFooterInView] = useState(false);

  useEffect(() => {
    const node = targetRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setTarget({ inView: entry.isIntersecting, above: entry.boundingClientRect.bottom <= 0 });
    });
    observer.observe(node);
    const footer = document.querySelector("footer");
    const footerObserver = footer ? new IntersectionObserver(([entry]) => setFooterInView(entry.isIntersecting)) : null;
    if (footer) footerObserver?.observe(footer);
    return () => {
      observer.disconnect();
      footerObserver?.disconnect();
    };
  }, [targetRef]);

  const isDesktop = useIsDesktop();
  const visible = target !== null && !target.inView && (isDesktop ? target.above && !footerInView : true);

  // The chat button lifts above this bar on every size, so it never covers the buy buttons.
  useEffect(() => {
    setBuyBarVisible(visible);
    return () => setBuyBarVisible(false);
  }, [visible, setBuyBarVisible]);

  function chooseOptions() {
    targetRef.current?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
    onAdd(); // shows which option is missing
  }

  const hasDiscount = compareAtPrice !== undefined && compareAtPrice > price;

  return (
    <div
      data-testid="sticky-buy-bar"
      data-visible={visible ? "yes" : "no"}
      aria-hidden={!visible}
      inert={!visible}
      className={cn(
        "glass-bar fixed inset-x-0 bottom-0 z-40 border-t border-ink-200/60 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_30px_-12px_rgb(23_22_19/0.25)]",
        "transition-transform duration-300 ease-out motion-reduce:transition-none",
        visible ? "translate-y-0" : "translate-y-[110%]",
      )}
    >
      <div className="mx-auto flex max-w-md items-center gap-3 md:container-page md:max-w-none">
        {image ? (
          <span className="relative hidden size-12 shrink-0 overflow-hidden rounded-lg bg-ink-100 md:block">
            <ProductImage src={image} alt="" fill sizes="48px" className="object-cover" />
          </span>
        ) : null}
        <div className="min-w-0 shrink-0 md:flex-1">
          <p className="hidden truncate text-sm font-semibold text-ink-900 md:block">{name}</p>
          <p className="text-[11px] text-ink-500 md:hidden">{pick("মূল্য", "Price")}</p>
          <p className="flex items-baseline gap-2">
            <span className="text-lg leading-tight font-bold text-ink-900">{money(price)}</span>
            {hasDiscount ? <span className="hidden text-xs text-ink-400 line-through sm:inline">{money(compareAtPrice)}</span> : null}
            {variantLabel ? <span className="hidden truncate text-xs text-ink-500 md:inline">{variantLabel}</span> : null}
          </p>
        </div>
        {outOfStock ? (
          <p className="flex h-12 flex-1 items-center justify-center rounded-xl bg-ink-100 text-sm font-semibold text-ink-600 md:max-w-xs" role="status">
            {pick("স্টকে নেই", "Out of stock")}
          </p>
        ) : incomplete ? (
          <Button type="button" onClick={chooseOptions} className="h-12 flex-1 gap-1.5 bg-brand-600 text-sm text-white hover:bg-brand-700 md:max-w-xs">
            <ListChecks className="size-4" aria-hidden />
            {pick("অপশন বেছে নিন", "Choose options")}
          </Button>
        ) : (
          <div className="flex flex-1 gap-2 md:max-w-md md:flex-none">
            <Button type="button" data-testid="add-to-cart-sticky" onClick={onAdd} className="h-12 min-w-[6.5rem] flex-1 gap-1.5 bg-brand-600 text-sm text-white hover:bg-brand-700 md:px-6">
              <ShoppingBag className="size-4" aria-hidden />
              {pick("কার্টে যোগ", "Add to cart")}
            </Button>
            <Button type="button" data-testid="buy-now-sticky" onClick={onBuy} className="h-12 min-w-[6.5rem] flex-1 gap-1.5 bg-promo-700 text-sm text-white hover:bg-promo-800 md:px-6">
              <Zap className="size-4" aria-hidden />
              {pick("এখনই কিনুন", "Buy now")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
