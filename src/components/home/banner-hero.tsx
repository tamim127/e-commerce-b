"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useLocale } from "@/lib/i18n/use-locale";
import type { HeroBannerView } from "@/lib/home-layout";
import { cn } from "@/lib/utils";

const AUTOPLAY_MS = 6500;

/**
 * Hero made from the owner's banners (admin → Content → Hero banners): full-width photo, optional title,
 * subtitle and button. Auto-advances unless the visitor hovers, focuses or prefers reduced motion.
 */
export function BannerHero({ banners }: { banners: HeroBannerView[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reducedMotion = useReducedMotion();
  const { pick } = useLocale();
  const start = useRef<number | null>(null);
  const count = banners.length;

  useEffect(() => {
    if (count < 2 || paused || reducedMotion) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % count), AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [count, paused, reducedMotion, index]);

  const go = (next: number) => setIndex(((next % count) + count) % count);

  return (
    <section
      aria-roledescription="carousel"
      aria-label={pick("প্রধান অফার", "Featured offers")}
      className="relative overflow-hidden bg-ink-900"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onPointerDown={(e) => (start.current = e.clientX)}
      onPointerUp={(e) => {
        if (start.current === null) return;
        const dx = e.clientX - start.current;
        start.current = null;
        if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
      }}
    >
      <div className="relative h-[24rem] sm:h-[30rem] lg:h-[34rem]">
        {banners.map((b, i) => {
          const active = i === index;
          const title = pick(b.title.bn, b.title.en);
          const body = (
            <>
              <picture>
                {b.mobileImageUrl ? <source media="(max-width: 639px)" srcSet={b.mobileImageUrl} /> : null}
                {/* Owner-uploaded media of any size; a plain img keeps the art direction of <picture>. */}
                <img
                  src={b.imageUrl}
                  alt={b.alt}
                  className="absolute inset-0 size-full object-cover"
                  loading={i === 0 ? "eager" : "lazy"}
                  fetchPriority={i === 0 ? "high" : "auto"}
                  decoding="async"
                />
              </picture>
              {title || b.subtitle || b.cta ? (
                <>
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-black/65 via-black/30 to-transparent" />
                  <div className="container-page relative flex h-full flex-col justify-center">
                    <div className="max-w-xl text-white">
                      {title ? <h2 className="text-3xl leading-tight font-bold sm:text-4xl lg:text-5xl">{title}</h2> : null}
                      {b.subtitle ? <p className="mt-3 text-base text-white/85 sm:text-lg">{pick(b.subtitle.bn, b.subtitle.en)}</p> : null}
                      {b.cta && b.linkUrl ? (
                        <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-ink-900 shadow-lg transition group-hover:bg-brand-50">
                          {pick(b.cta.bn, b.cta.en)} <ArrowRight className="size-4" aria-hidden />
                        </span>
                      ) : null}
                    </div>
                  </div>
                </>
              ) : null}
            </>
          );
          return (
            <div
              key={b.id}
              role="group"
              aria-roledescription="slide"
              aria-label={pick(`${i + 1} / ${count}`, `${i + 1} of ${count}`)}
              aria-hidden={!active}
              className={cn("absolute inset-0 transition-opacity duration-700", active ? "z-10 opacity-100" : "pointer-events-none opacity-0")}
            >
              {b.linkUrl ? (
                <Link href={b.linkUrl} tabIndex={active ? 0 : -1} className="group block size-full" aria-label={title || b.alt}>
                  {body}
                </Link>
              ) : (
                body
              )}
            </div>
          );
        })}
      </div>

      {count > 1 ? (
        <>
          <button
            type="button"
            onClick={() => go(index - 1)}
            aria-label={pick("আগের ব্যানার", "Previous banner")}
            className="absolute top-1/2 left-3 z-20 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-white/80 text-ink-900 shadow backdrop-blur transition hover:bg-white sm:grid"
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            aria-label={pick("পরের ব্যানার", "Next banner")}
            className="absolute top-1/2 right-3 z-20 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-white/80 text-ink-900 shadow backdrop-blur transition hover:bg-white sm:grid"
          >
            <ChevronRight className="size-5" aria-hidden />
          </button>
          <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 gap-2">
            {banners.map((b, i) => (
              <button
                key={b.id}
                type="button"
                onClick={() => go(i)}
                aria-label={pick(`ব্যানার ${i + 1}`, `Banner ${i + 1}`)}
                aria-current={i === index}
                className={cn("h-2 rounded-full transition-all", i === index ? "w-6 bg-white" : "w-2 bg-white/50 hover:bg-white/80")}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
