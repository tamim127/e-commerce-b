"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { ChevronLeft, ChevronRight, Minus, Plus, X } from "lucide-react";
import { ProductImage } from "@/components/shared/product-image";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import { clampPan, stepIndex, swipeDirection } from "@/lib/discovery";
import { useLocale } from "@/lib/i18n/use-locale";
import { localDigits } from "@/components/shared/locale-digits";
import { cn } from "@/lib/utils";

const MAX_SCALE = 4;
const TAP_SCALE = 2.5;
const DOUBLE_TAP_MS = 300;

interface GalleryViewerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  images: string[];
  alt: string;
  index: number;
  onIndexChange: (index: number) => void;
}

interface Gesture {
  pointers: Map<number, { x: number; y: number }>;
  startX: number;
  startY: number;
  startPan: { x: number; y: number };
  startScale: number;
  startDistance: number;
  moved: boolean;
  pinched: boolean;
}

const distance = (points: Array<{ x: number; y: number }>) => Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);

/**
 * Fullscreen image viewer (#12): swipe or arrow keys to change image, pinch / double-tap / double-click / +- keys
 * to zoom, drag to pan while zoomed, ESC to close (focus trapped by the dialog). Loaded on demand by ProductGallery.
 */
export function GalleryViewer({ open, onOpenChange, images, alt, index, onIndexChange }: GalleryViewerProps) {
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragX, setDragX] = useState(0);
  const [gesturing, setGesturing] = useState(false);
  const { locale, pick } = useLocale();
  const stageRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const count = images.length;

  // A new image always opens unzoomed.
  const [shownIndex, setShownIndex] = useState(index);
  if (shownIndex !== index) {
    setShownIndex(index);
    setScale(1);
    setPan({ x: 0, y: 0 });
    setDragX(0);
  }

  useEffect(() => {
    if (!open) {
      gesture.current = null;
      lastTap.current = null;
    }
  }, [open]);

  const go = (delta: number) => {
    if (count > 1) onIndexChange(stepIndex(index, delta, count));
  };

  function stageSize() {
    const rect = stageRef.current?.getBoundingClientRect();
    return { width: rect?.width ?? 0, height: rect?.height ?? 0, left: rect?.left ?? 0, top: rect?.top ?? 0 };
  }

  /** Zoom to `next`, keeping the point (clientX, clientY) under the finger/cursor where possible. */
  function zoomTo(next: number, clientX?: number, clientY?: number) {
    const target = Math.min(MAX_SCALE, Math.max(1, next));
    const { width, height, left, top } = stageSize();
    if (target === 1) {
      setScale(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    let x = pan.x;
    let y = pan.y;
    if (clientX !== undefined && clientY !== undefined) {
      const px = clientX - left - width / 2;
      const py = clientY - top - height / 2;
      x = -px * (target - 1);
      y = -py * (target - 1);
    } else {
      x = (pan.x / scale) * target;
      y = (pan.y / scale) * target;
    }
    setScale(target);
    setPan(clampPan(x, y, target, width, height));
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const g: Gesture = gesture.current ?? {
      pointers: new Map(),
      startX: event.clientX,
      startY: event.clientY,
      startPan: pan,
      startScale: scale,
      startDistance: 0,
      moved: false,
      pinched: false,
    };
    g.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    gesture.current = g;
    if (g.pointers.size === 2) {
      gesture.current = {
        ...g,
        startDistance: distance([...g.pointers.values()]) || 1,
        startScale: scale,
        startPan: pan,
        pinched: true,
      };
      setDragX(0);
    }
    setGesturing(true);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || !g.pointers.has(event.pointerId)) return;
    g.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const { width, height } = stageSize();
    if (g.pointers.size >= 2) {
      const next = Math.min(MAX_SCALE, Math.max(1, (g.startScale * distance([...g.pointers.values()])) / g.startDistance));
      setScale(next);
      setPan(clampPan((g.startPan.x / g.startScale) * next, (g.startPan.y / g.startScale) * next, next, width, height));
      g.moved = true;
      return;
    }
    const dx = event.clientX - g.startX;
    const dy = event.clientY - g.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) g.moved = true;
    if (scale > 1) setPan(clampPan(g.startPan.x + dx, g.startPan.y + dy, scale, width, height));
    else if (!g.pinched && count > 1) setDragX(dx);
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g) return;
    g.pointers.delete(event.pointerId);
    if (g.pointers.size > 0) {
      // One finger of a pinch lifted: continue as a pan from here.
      const [rest] = [...g.pointers.values()];
      g.startX = rest.x;
      g.startY = rest.y;
      g.startPan = pan;
      return;
    }
    gesture.current = null;
    setGesturing(false);
    setDragX(0);
    if (event.type === "pointercancel") return;

    if (!g.moved && !g.pinched) {
      const now = Date.now();
      const prev = lastTap.current;
      if (prev && now - prev.time < DOUBLE_TAP_MS && Math.hypot(prev.x - event.clientX, prev.y - event.clientY) < 30) {
        lastTap.current = null;
        if (scale > 1) zoomTo(1);
        else zoomTo(TAP_SCALE, event.clientX, event.clientY);
      } else {
        lastTap.current = { time: now, x: event.clientX, y: event.clientY };
      }
      return;
    }
    if (scale === 1 && !g.pinched) {
      const direction = swipeDirection(event.clientX - g.startX, event.clientY - g.startY);
      if (direction !== 0) go(-direction);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      zoomTo(scale + 0.75);
    } else if (event.key === "-" || event.key === "_") {
      event.preventDefault();
      zoomTo(scale - 0.75);
    } else if (event.key === "0") {
      zoomTo(1);
    }
  }

  const src = images[index] ?? images[0];
  const iconButton =
    "flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-40";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay className="bg-black/90 supports-backdrop-filter:backdrop-blur-sm" />
        <DialogPrimitive.Popup
          data-testid="gallery-viewer"
          onKeyDown={onKeyDown}
          className="fixed inset-0 z-50 flex flex-col text-white outline-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 motion-reduce:animate-none"
        >
          <DialogPrimitive.Title className="sr-only">{pick(`${alt}: ছবি বড় করে দেখা`, `${alt}: enlarged image`)}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            {pick("ডানে-বামে সোয়াইপ বা তীর চিহ্ন দিয়ে ছবি বদলান। দুই আঙুলে বা ডাবল-ট্যাপে জুম করুন। বন্ধ করতে Escape চাপুন।", "Swipe left or right or use the arrow keys to change image. Pinch or double-tap to zoom. Press Escape to close.")}
          </DialogPrimitive.Description>

          <div className="flex items-center justify-between gap-3 px-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-2 sm:px-5">
            <p className="min-w-0 truncate text-sm font-medium" aria-live="polite">
              <span className="tabular-nums">
                {localDigits(index + 1, locale)} / {localDigits(count, locale)}
              </span>
              <span className="ml-3 hidden text-white/70 sm:inline">{alt}</span>
            </p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => zoomTo(scale - 0.75)} disabled={scale <= 1} aria-label={pick("ছোট করুন", "Zoom out")} className={iconButton}>
                <Minus className="size-5" aria-hidden />
              </button>
              <button type="button" onClick={() => zoomTo(scale + 0.75)} disabled={scale >= MAX_SCALE} aria-label={pick("বড় করুন", "Zoom in")} className={iconButton}>
                <Plus className="size-5" aria-hidden />
              </button>
              <DialogPrimitive.Close aria-label={pick("বন্ধ করুন", "Close")} className={iconButton}>
                <X className="size-5" aria-hidden />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div className="relative min-h-0 flex-1">
            <div
              ref={stageRef}
              data-testid="gallery-viewer-stage"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className={cn("absolute inset-0 touch-none overflow-hidden select-none", scale > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in")}
            >
              <div
                className={cn("absolute inset-2 sm:inset-6", !gesturing && "motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out")}
                style={{ transform: `translate3d(${pan.x + dragX}px, ${pan.y}px, 0) scale(${scale})` }}
              >
                <ProductImage key={src} src={src} alt={pick(`${alt} — ছবি ${localDigits(index + 1, locale)}`, `${alt} — image ${localDigits(index + 1, locale)}`)} fill sizes="100vw" draggable={false} className="object-contain" />
              </div>
            </div>

            {count > 1 ? (
              <>
                <button type="button" onClick={() => go(-1)} aria-label={pick("আগের ছবি", "Previous image")} className={cn(iconButton, "absolute top-1/2 left-2 -translate-y-1/2 bg-black/40 sm:left-5 sm:size-12")}>
                  <ChevronLeft className="size-6" aria-hidden />
                </button>
                <button type="button" onClick={() => go(1)} aria-label={pick("পরের ছবি", "Next image")} className={cn(iconButton, "absolute top-1/2 right-2 -translate-y-1/2 bg-black/40 sm:right-5 sm:size-12")}>
                  <ChevronRight className="size-6" aria-hidden />
                </button>
              </>
            ) : null}
          </div>

          {count > 1 ? (
            <ul className="scrollbar-hide flex justify-start gap-2 overflow-x-auto px-3 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:justify-center" aria-label={pick("ছবির তালিকা", "Image list")}>
              {images.map((image, i) => (
                <li key={image + i} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => onIndexChange(i)}
                    aria-label={pick(`ছবি ${localDigits(i + 1, locale)}`, `Image ${localDigits(i + 1, locale)}`)}
                    aria-current={i === index ? "true" : undefined}
                    className={cn(
                      "relative block size-14 overflow-hidden rounded-lg border-2 bg-white/10 transition",
                      i === index ? "border-white" : "border-transparent opacity-60 hover:opacity-100",
                    )}
                  >
                    <ProductImage src={image} alt="" fill sizes="56px" className="object-cover" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="h-[calc(0.75rem+env(safe-area-inset-bottom))]" />
          )}
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  );
}
