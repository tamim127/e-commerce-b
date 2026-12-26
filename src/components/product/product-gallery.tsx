"use client";

import { ProductImage } from "@/components/shared/product-image";
import { useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { ChevronLeft, ChevronRight, Expand } from "lucide-react";
import dynamic from "next/dynamic";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { stepIndex } from "@/lib/discovery";
import { formatCount, toBengaliDigits } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import { cn } from "@/lib/utils";

// The fullscreen viewer (dialog + gesture code) loads the first time the gallery is hovered, focused or opened.
const GalleryViewer = dynamic(() => import("@/components/discovery/gallery-viewer").then((m) => m.GalleryViewer), { ssr: false });

interface ProductGalleryProps {
  images: string[];
  alt: string;
}

/**
 * Product gallery (#12): swipeable main image (native scroll-snap), hover zoom with a mouse, arrows and thumbnails,
 * and a fullscreen viewer with pinch / double-tap zoom, swipe, arrow keys and ESC.
 */
export function ProductGallery({ images: rawImages, alt }: ProductGalleryProps) {
  const images = rawImages.length > 0 ? rawImages : [""];
  const count = images.length;
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerLoaded, setViewerLoaded] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const { locale, pick } = useLocale();
  const num = (n: number) => (locale === "en" ? new Intl.NumberFormat("en-IN").format(n) : formatCount(n));

  function scrollToSlide(i: number) {
    const track = trackRef.current;
    if (!track) return;
    track.scrollTo({ left: i * track.clientWidth, behavior: reducedMotion ? "auto" : "smooth" });
  }

  function show(i: number) {
    setIndex(i);
    setZoom(null);
    scrollToSlide(i);
  }

  function openViewer() {
    setViewerLoaded(true);
    setViewerOpen(true);
  }

  function onTrackScroll() {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const next = Math.round(track.scrollLeft / track.clientWidth);
    if (next !== index && next >= 0 && next < count) {
      setIndex(next);
      setZoom(null);
    }
  }

  function onMouseMove(event: MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    setZoom({ x: ((event.clientX - rect.left) / rect.width) * 100, y: ((event.clientY - rect.top) / rect.height) * 100 });
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (count < 2) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      show(stepIndex(index, event.key === "ArrowRight" ? 1 : -1, count));
    }
  }

  const navButton =
    "absolute top-1/2 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink-800 shadow-card transition hover:bg-white focus-visible:opacity-100 md:opacity-0 md:group-hover/gallery:opacity-100";

  return (
    <div className="flex flex-col gap-4 md:flex-row-reverse md:items-start">
      <div
        className="group/gallery relative min-w-0 flex-1"
        role="region"
        aria-roledescription={pick("ছবির গ্যালারি", "Image gallery")}
        aria-label={pick(`${alt} — ছবি`, `${alt} — images`)}
        onKeyDown={onKeyDown}
        onPointerEnter={() => setViewerLoaded(true)}
        onFocus={() => setViewerLoaded(true)}
      >
        <div
          ref={trackRef}
          onScroll={onTrackScroll}
          data-testid="gallery-track"
          className="scrollbar-hide flex aspect-square w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-3xl glass"
        >
          {images.map((src, i) => (
            <button
              key={src + i}
              type="button"
              onClick={openViewer}
              onMouseMove={i === index ? onMouseMove : undefined}
              onMouseLeave={() => setZoom(null)}
              tabIndex={i === index ? 0 : -1}
              aria-hidden={i === index ? undefined : true}
              aria-label={pick(`${alt} — ছবি ${toBengaliDigits(i + 1)}, বড় করে দেখুন`, `${alt} — image ${i + 1}, view larger`)}
              data-testid={i === index ? "gallery-main" : undefined}
              className="relative block aspect-square w-full shrink-0 cursor-zoom-in snap-center snap-always overflow-hidden"
            >
              <ProductImage
                src={src}
                alt={i === 0 ? alt : ""}
                fill
                preload={i === 0}
                loading={i === 0 ? "eager" : "lazy"}
                fetchPriority={i === 0 ? "high" : undefined}
                sizes="(min-width: 1024px) 560px, (min-width: 768px) 60vw, 100vw"
                className={cn("object-cover transition-transform duration-200 ease-out motion-reduce:transition-none", i === index && zoom && "scale-[2.2]")}
                style={i === index && zoom ? { transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
              />
            </button>
          ))}
        </div>

        {count > 1 ? (
          <>
            <button type="button" onClick={() => show(stepIndex(index, -1, count))} aria-label={pick("আগের ছবি", "Previous image")} className={cn(navButton, "left-3 hidden sm:flex")}>
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <button type="button" onClick={() => show(stepIndex(index, 1, count))} aria-label={pick("পরের ছবি", "Next image")} className={cn(navButton, "right-3 hidden sm:flex")}>
              <ChevronRight className="size-5" aria-hidden />
            </button>
            <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 md:hidden" aria-hidden>
              {images.map((src, i) => (
                <span key={src + i} className={cn("h-1.5 rounded-full bg-white shadow-sm transition-all", i === index ? "w-5" : "w-1.5 opacity-60")} />
              ))}
            </div>
            <p className="sr-only" aria-live="polite">
              {pick(`ছবি ${toBengaliDigits(index + 1)} / ${toBengaliDigits(count)}`, `Image ${num(index + 1)} of ${num(count)}`)}
            </p>
          </>
        ) : null}

        <button
          type="button"
          onClick={openViewer}
          aria-label={pick("পূর্ণ পর্দায় দেখুন", "View fullscreen")}
          className="absolute right-3 bottom-3 z-10 flex size-11 items-center justify-center rounded-full bg-white/90 text-ink-700 shadow-sm transition hover:bg-white hover:text-brand-700"
        >
          <Expand className="size-4" aria-hidden />
        </button>
      </div>

      {count > 1 ? (
        <ul className="scrollbar-hide flex gap-2 overflow-x-auto md:max-h-[34rem] md:flex-col md:overflow-y-auto" aria-label={pick("ছবির তালিকা", "Image list")}>
          {images.map((src, i) => (
            <li key={src + i} className="shrink-0">
              <button
                type="button"
                onClick={() => show(i)}
                aria-pressed={i === index}
                aria-label={pick(`ছবি ${toBengaliDigits(i + 1)}`, `Image ${i + 1}`)}
                className={cn(
                  "relative block size-16 overflow-hidden rounded-xl border-2 bg-white/70 transition sm:size-20",
                  i === index ? "border-brand-600" : "border-transparent hover:border-ink-200",
                )}
              >
                <ProductImage src={src} alt="" fill sizes="80px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {viewerLoaded ? (
        <GalleryViewer
          open={viewerOpen}
          onOpenChange={setViewerOpen}
          images={images}
          alt={alt}
          index={index}
          onIndexChange={(i) => {
            setIndex(i);
            // Keep the page gallery on the same image without animating behind the viewer.
            const track = trackRef.current;
            if (track) track.scrollTo({ left: i * track.clientWidth, behavior: "auto" });
          }}
        />
      ) : null}
    </div>
  );
}
