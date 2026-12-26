"use client";

import { ProductImage } from "@/components/shared/product-image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { toBengaliDigits } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import { cn } from "@/lib/utils";

export interface Bilingual {
  bn: string;
  en: string;
}

export interface HeroSlide {
  id: string;
  eyebrow: Bilingual;
  title: Bilingual;
  text: Bilingual;
  badge: Bilingual;
  href: string;
  productHref: string;
  productName: string;
  price: string;
  image: string;
  /** Slide background colour. */
  background: string;
  /** Colour of the disc behind the product. */
  disc: string;
}

const AUTOPLAY_MS = 6500;
const SWIPE_THRESHOLD = 50;

/** Full-width hero carousel: auto-advances, pauses on hover or focus, swipes on touch. */
export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [stopped, setStopped] = useState(false);
  // Slides stack in the same box, so the browser would fetch every slide image at once and starve the first
  // (LCP) image of bandwidth. Later slides get their images once the page has finished loading.
  const [warm, setWarm] = useState(0);
  const reducedMotion = useReducedMotion();
  const { locale, pick } = useLocale();
  const digits = (n: number) => (locale === "en" ? String(n) : toBengaliDigits(n));
  const L = (x: Bilingual) => pick(x.bn, x.en);
  useEffect(() => {
    // One extra slide image per timer tick, so mounting them never forms a single long task.
    const timers: number[] = [];
    const arm = () => {
      for (let step = 1; step < slides.length; step += 1) timers.push(window.setTimeout(() => setWarm(step), 400 + step * 350));
    };
    if (document.readyState === "complete") arm();
    else window.addEventListener("load", arm, { once: true });
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      window.removeEventListener("load", arm);
    };
  }, [slides.length]);
  const pointerStart = useRef<number | null>(null);
  const count = slides.length;
  const playing = !stopped && !reducedMotion && count > 1;
  const paused = hovered || focused;

  // One timeout per slide: any change of slide (auto or manual) restarts the countdown,
  // so a click is never followed by an immediate auto-advance.
  useEffect(() => {
    if (!playing || paused) return;
    const timer = window.setTimeout(() => setIndex((current) => (current + 1) % count), AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [playing, paused, count, index]);

  if (count === 0) return null;

  const go = (next: number) => setIndex(((next % count) + count) % count);

  return (
    <section
      aria-roledescription="carousel"
      aria-label={pick("প্রধান অফার", "Main offers")}
      className="relative touch-pan-y overflow-hidden"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
      onPointerDown={(event) => {
        pointerStart.current = event.clientX;
      }}
      onPointerUp={(event) => {
        if (pointerStart.current === null) return;
        const delta = event.clientX - pointerStart.current;
        pointerStart.current = null;
        if (Math.abs(delta) > SWIPE_THRESHOLD) go(delta < 0 ? index + 1 : index - 1);
      }}
    >
      <div className="relative h-[38rem] [@media(max-height:640px)]:h-[31rem] sm:h-[34rem] lg:h-[36rem]" aria-live={playing && !paused ? "off" : "polite"}>
        {slides.map((slide, i) => {
          const active = i === index;
          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${digits(i + 1)} / ${digits(count)}: ${L(slide.title)}`}
              aria-hidden={!active}
              inert={!active}
              className={cn("absolute inset-0 transition-opacity duration-700 ease-out", active ? "z-10 opacity-100" : "z-0 opacity-0")}
              style={{ backgroundColor: slide.background }}
            >
              <div className="container-page grid h-full grid-rows-[minmax(0,1fr)_auto] items-center gap-4 pt-6 pb-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:grid-rows-1 lg:gap-10 lg:py-0">
                <div className={cn("order-last text-white transition duration-700 lg:order-first", active ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0")}>
                  <p className="flex items-center gap-3 text-sm font-medium text-white/75">
                    <span className="h-px w-8 bg-white/50" aria-hidden />
                    {L(slide.eyebrow)}
                  </p>
                  <h2 className="mt-4 max-w-xl text-3xl leading-[1.12] font-bold tracking-tight sm:text-5xl lg:text-6xl">{L(slide.title)}</h2>
                  <p className="mt-4 max-w-md text-base leading-relaxed text-white/80 sm:text-lg">{L(slide.text)}</p>
                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <Link
                      href={slide.href}
                      className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-[15px] font-semibold text-ink-900 transition hover:bg-ink-100"
                    >
                      {pick("এখনই কেনাকাটা করুন", "Shop now")}
                      <ArrowRight className="size-4" aria-hidden />
                    </Link>
                    <span className="rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur-md">{L(slide.badge)}</span>
                  </div>
                </div>

                <div className="relative order-first h-full min-h-0 lg:order-last">
                  <span
                    className="absolute top-1/2 left-1/2 aspect-square w-[min(78%,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{ backgroundColor: slide.disc }}
                    aria-hidden
                  />
                  <div className={cn("absolute inset-0 transition duration-700", active ? "scale-100 opacity-100" : "scale-95 opacity-0")}>
                    {i === 0 || i <= warm || active ? (
                      <ProductImage
                      src={slide.image}
                      alt={slide.productName}
                      fill
                      preload={i === 0}
                      loading={i === 0 || i <= warm ? "eager" : "lazy"}
                      fetchPriority={i === 0 ? "high" : "auto"}
                      sizes="(min-width: 1024px) 45vw, 90vw"
                      className="object-contain p-6 drop-shadow-[0_28px_36px_rgba(0,0,0,0.35)] lg:p-12"
                    />
                    ) : null}
                  </div>
                  <Link
                    href={slide.productHref}
                    className="absolute right-0 bottom-2 hidden max-w-64 rounded-xl glass-strong px-4 py-3 text-ink-900 transition hover:-translate-y-0.5 sm:block lg:bottom-20"
                  >
                    <span className="block truncate text-sm font-medium text-ink-600">{slide.productName}</span>
                    <span className="block text-lg font-bold">{slide.price}</span>
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {count > 1 ? (
        <div className="absolute inset-x-0 bottom-0 z-20">
          <div className="container-page flex items-center justify-between gap-4 pb-6">
            <div className="flex items-center gap-2">
              {slides.map((slide, i) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`${pick("স্লাইড", "Slide")} ${digits(i + 1)}: ${L(slide.eyebrow)}`}
                  aria-current={i === index ? "true" : undefined}
                  className="flex h-11 min-w-6 items-center justify-center px-0.5"
                >
                  <span className={cn("block h-1 rounded-full transition-all duration-500", i === index ? "w-10 bg-white" : "w-5 bg-white/40 hover:bg-white/70")} />
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="mr-2 hidden text-sm font-medium whitespace-nowrap text-white/70 tabular-nums sm:inline" aria-hidden>
                {digits(index + 1).padStart(2, "0")} / {digits(count).padStart(2, "0")}
              </span>
              {!reducedMotion ? (
                <button
                  type="button"
                  onClick={() => setStopped((value) => !value)}
                  aria-label={stopped ? pick("স্লাইড চালু করুন", "Play slides") : pick("স্লাইড থামান", "Pause slides")}
                  className="flex size-11 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20"
                >
                  {stopped ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => go(index - 1)}
                aria-label={pick("আগের স্লাইড", "Previous slide")}
                className="flex size-11 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20"
              >
                <ChevronLeft className="size-5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => go(index + 1)}
                aria-label={pick("পরের স্লাইড", "Next slide")}
                className="flex size-11 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20"
              >
                <ChevronRight className="size-5" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
