import Image from "next/image";
import Link from "next/link";
import { SITE_CONFIG } from "@/config/site";
import { cn } from "@/lib/utils";

/** Intrinsic size of public/brand/kroybela-logo.png (tagline removed). */
const LOGO_WIDTH = 1432;
const LOGO_HEIGHT = 480;

/**
 * Site logo. The letter on the bag is cut out of the artwork, so on dark
 * backgrounds (`inverted`) the logo sits on a white plate to stay legible.
 */
export function Logo({ className, inverted = false, priority = false }: { className?: string; inverted?: boolean; priority?: boolean }) {
  return (
    <Link
      href="/"
      aria-label={`${SITE_CONFIG.name} — হোমপেজ`}
      className={cn("inline-flex shrink-0 items-center", inverted && "rounded-xl bg-white px-3 py-2", className)}
    >
      <Image
        src="/brand/kroybela-logo.png"
        alt={`${SITE_CONFIG.name} (${SITE_CONFIG.nameEn})`}
        width={LOGO_WIDTH}
        height={LOGO_HEIGHT}
        priority={priority}
        sizes="(min-width: 640px) 160px, 120px"
        className="h-9 w-auto sm:h-11"
      />
    </Link>
  );
}
