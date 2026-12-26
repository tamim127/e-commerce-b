"use client";

import { Heart } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { useWishlistStore } from "@/stores/wishlist-store";
import { burstHeart } from "@/components/shared/motion/motion";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n/use-locale";

interface WishlistButtonProps {
  productId: string;
  productName: string;
  className?: string;
  /** Icon-only compact variant for product cards. */
  compact?: boolean;
}

export function WishlistButton({ productId, productName, className, compact = false }: WishlistButtonProps) {
  const { pick } = useLocale();
  const hydrated = useIsHydrated();
  const saved = useWishlistStore((s) => s.productIds.includes(productId));
  const toggle = useWishlistStore((s) => s.toggle);
  const active = hydrated && saved;

  function handleClick(event: React.MouseEvent<HTMLElement>) {
    const nowSaved = !saved;
    toggle(productId);
    if (nowSaved) burstHeart(event.currentTarget);
    if (nowSaved) toast.success(pick("উইশলিস্টে যোগ হয়েছে", "Added to wishlist"), { description: productName });
    else toast(pick("উইশলিস্ট থেকে সরানো হয়েছে", "Removed from wishlist"), { description: productName });
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={active}
        aria-label={active ? pick(`${productName} উইশলিস্ট থেকে সরান`, `Remove ${productName} from wishlist`) : pick(`${productName} উইশলিস্টে যোগ করুন`, `Add ${productName} to wishlist`)}
        className={cn(
          "flex size-9 items-center justify-center rounded-full bg-white/95 text-ink-600 shadow-sm transition hover:text-promo-700",
          active && "text-promo-700",
          className,
        )}
      >
        <Heart className={cn("size-4", active && "fill-current")} aria-hidden />
      </button>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={handleClick}
      aria-pressed={active}
      className={cn("h-12 gap-2 px-5", active && "border-promo-500 text-promo-700", className)}
    >
      <Heart className={cn("size-5", active && "fill-current")} aria-hidden />
      {active ? pick("উইশলিস্টে আছে", "In wishlist") : pick("উইশলিস্টে যোগ করুন", "Add to wishlist")}
    </Button>
  );
}
