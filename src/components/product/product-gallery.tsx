"use client";

import Image from "next/image";
import { useState } from "react";
import { Maximize2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface ProductGalleryProps {
  images: string[];
  alt: string;
}

/** Main image with hover zoom, a full-size preview dialog, and thumbnails. */
export function ProductGallery({ images, alt }: ProductGalleryProps) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const current = images[index] ?? images[0];

  return (
    <div className="flex flex-col gap-4 md:flex-row-reverse md:items-start">
      <div className="relative min-w-0 flex-1">
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          onMouseMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            setZoom({
              x: ((event.clientX - rect.left) / rect.width) * 100,
              y: ((event.clientY - rect.top) / rect.height) * 100,
            });
          }}
          onMouseLeave={() => setZoom(null)}
          aria-label={`${alt} — বড় করে দেখুন`}
          className="relative block aspect-square w-full cursor-zoom-in overflow-hidden rounded-3xl bg-white shadow-card"
        >
          <Image
            src={current}
            alt={alt}
            fill
            priority
            sizes="(min-width: 1024px) 560px, (min-width: 768px) 60vw, 100vw"
            className={cn("object-cover transition-transform duration-200 ease-out", zoom && "scale-[2.2]")}
            style={zoom ? { transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
          />
          <span className="absolute right-3 bottom-3 flex size-9 items-center justify-center rounded-full bg-white/90 text-ink-700 shadow-sm" aria-hidden>
            <Maximize2 className="size-4" />
          </span>
        </button>
      </div>

      {images.length > 1 ? (
        <ul className="flex gap-2 overflow-x-auto md:flex-col" aria-label="ছবির তালিকা">
          {images.map((src, i) => (
            <li key={src + i}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-pressed={i === index}
                aria-label={`ছবি ${i + 1}`}
                className={cn(
                  "relative block size-16 overflow-hidden rounded-xl border-2 bg-white transition sm:size-20",
                  i === index ? "border-brand-600" : "border-transparent hover:border-ink-200",
                )}
              >
                <Image src={src} alt="" fill sizes="80px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-3xl p-3 sm:p-4">
          <DialogTitle className="sr-only">{alt}</DialogTitle>
          <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-ink-50">
            <Image src={current} alt={alt} fill sizes="(min-width: 768px) 768px, 100vw" className="object-contain" />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
