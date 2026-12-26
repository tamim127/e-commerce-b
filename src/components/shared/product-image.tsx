"use client";

import Image, { type ImageProps } from "next/image";
import { useState, type ReactNode } from "react";
import { ImageOff } from "lucide-react";
import { useLocale } from "@/lib/i18n/use-locale";

/** next/image with a neutral placeholder when the picture cannot be loaded (missing URL or failed request). */
/** `fallback` replaces the default placeholder (pass `null` for decorative images that may simply disappear). */
export function ProductImage({ src, alt, fallback, ...props }: ImageProps & { fallback?: ReactNode }) {
  const [failed, setFailed] = useState(false);
  const { pick } = useLocale();
  if (failed || !src) {
    if (fallback !== undefined) return <>{fallback}</>;
    return (
      <span role="img" aria-label={String(alt) || pick("ছবি পাওয়া যায়নি", "Image not available")} className="absolute inset-0 flex items-center justify-center bg-ink-100 text-ink-400">
        <ImageOff className="size-8" aria-hidden />
      </span>
    );
  }
  return (
    <Image
      {...props}
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      // An image can fail before React hydrates, in which case onError never fires: check on mount too.
      ref={(img) => {
        if (img && img.complete && img.naturalWidth === 0 && img.currentSrc) setFailed(true);
      }}
    />
  );
}
