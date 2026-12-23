"use client";

import { ProductImage } from "@/components/shared/product-image";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

/** Full-size preview. Loaded on demand by ProductGallery so the dialog library stays out of the first load. */
export function ProductLightbox({ open, onOpenChange, src, alt }: { open: boolean; onOpenChange: (open: boolean) => void; src: string; alt: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] overflow-y-auto p-3 sm:max-w-3xl sm:p-4">
        <DialogTitle className="sr-only">{alt}</DialogTitle>
        <div className="relative mx-auto aspect-square w-[min(100%,calc(100dvh-6rem))] overflow-hidden rounded-xl bg-white/50">
          <ProductImage src={src} alt={alt} fill sizes="(min-width: 768px) 768px, 100vw" className="object-contain" />
        </div>
      </DialogContent>
    </Dialog>
  );
}
