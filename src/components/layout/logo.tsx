"use client";

import { ProductImage } from "@/components/shared/product-image";
import Link from "next/link";
import { SITE_CONFIG } from "@/config/site";
import { useLocale } from "@/lib/i18n/use-locale";
import { cn } from "@/lib/utils";

/** Intrinsic size of public/brand/kroybela-logo.png (tagline removed). */
const LOGO_WIDTH = 1432;
const LOGO_HEIGHT = 480;

/**
 * Site logo. The letter on the bag is cut out of the artwork, so on dark
 * backgrounds (`inverted`) the logo sits on a white plate to stay legible.
 */
export function Logo({ className, inverted = false, priority = false }: { className?: string; inverted?: boolean; priority?: boolean }) {
  const { pick } = useLocale();
  return (
    <Link
      href="/"
      aria-label={pick(`${SITE_CONFIG.name} — হোমপেজ`, `${SITE_CONFIG.nameEn} — Home`)}
      className={cn("inline-flex shrink-0 items-center", inverted && "rounded-xl bg-white px-3 py-2", className)}
    >
      <ProductImage
        src="/brand/kroybela-logo.png"
        fallback={<span className={cn("text-xl font-bold text-brand-700", inverted && "text-brand-800")}>{SITE_CONFIG.name}</span>}
        alt={`${SITE_CONFIG.name} (${SITE_CONFIG.nameEn})`}
        width={LOGO_WIDTH}
        height={LOGO_HEIGHT}
        loading={priority ? "eager" : undefined}
        sizes="(min-width: 640px) 160px, 120px"
        className="h-9 w-auto max-w-[34vw] object-contain object-left sm:h-11 sm:max-w-none"
      />
    </Link>
  );
}
