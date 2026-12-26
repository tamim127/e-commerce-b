"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, Copy, Gift, X } from "lucide-react";
import { useAuthStore } from "@/stores/auth-store";
import { WELCOME_OFFER_DWELL_MS, isWelcomeOfferPath, markShown, readLastShown, shouldShowWelcomeOffer, storageAvailable } from "@/lib/conversion/welcome-offer";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n/use-locale";
import { useFeatureSettings } from "./use-feature-settings";

function localStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Welcome offer card (Features v2 #2, redesigned after owner feedback 2026-12-24).
 *
 * NOT a modal: no backdrop, no blur, no focus trap, no scroll lock, so it can never block shopping. A small card in the
 * bottom-left corner on desktop (the floating chat sits bottom-right) and a slim sheet above the tab bar on phones.
 * Home page only, guests only, at most once per 7 days (lib/conversion/welcome-offer.ts), and only after the visitor
 * scrolled or stayed WELCOME_OFFER_DWELL_MS. Escape or the close button dismisses it; leaving the home page hides it.
 * Announced politely (role="region" + aria-live) without moving focus. Reduced motion: no slide-in.
 * The owner switches it off with the welcomeOffer.enabled site setting; the coupon is validated by the server at checkout.
 */
export default function WelcomeOfferPopup() {
  const pathname = usePathname();
  const { settings, ready } = useFeatureSettings();
  const signedIn = useAuthStore((s) => s.user !== null || s.status === "authenticated");
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const decided = useRef(false);
  const titleId = useId();
  const { pick } = useLocale();
  const offer = settings.welcomeOffer;
  const onAllowedPage = isWelcomeOfferPath(pathname);

  // Decide once per page load, after the settings arrived; show after a scroll or the dwell time, whichever is first.
  useEffect(() => {
    if (!ready || decided.current || !onAllowedPage) return;
    const storage = localStore();
    const eligible = shouldShowWelcomeOffer({
      pathname,
      enabled: offer.enabled,
      couponCode: offer.couponCode,
      signedIn,
      lastShownAt: readLastShown(storage),
      now: Date.now(),
    });
    // Blocked storage would repeat the card on every visit: then it stays off.
    if (!eligible || !storageAvailable(storage)) return;
    decided.current = true;
    let done = false;
    const show = () => {
      if (done) return;
      done = true;
      cleanup();
      if (markShown(storage, Date.now())) setOpen(true);
    };
    const onScroll = () => {
      if (window.scrollY > 200) show();
    };
    const timer = window.setTimeout(show, WELCOME_OFFER_DWELL_MS);
    window.addEventListener("scroll", onScroll, { passive: true });
    function cleanup() {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    }
    return () => {
      cleanup();
      if (!done) decided.current = false; // not shown yet (e.g. left the page): may be decided again later
    };
  }, [ready, onAllowedPage, pathname, offer.enabled, offer.couponCode, signedIn]);

  // Escape dismisses (only while the card is visible; it never captures other keys).
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // A guest who signs in, or a disabled offer, hides it at once.
  const visible = open && onAllowedPage && !signedIn && offer.enabled && Boolean(offer.couponCode);
  if (!visible) return null;

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(offer.couponCode ?? "");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section
      role="region"
      aria-labelledby={titleId}
      aria-live="polite"
      data-testid="welcome-offer"
      className={cn(
        "fixed z-40 rounded-2xl border border-brand-200 bg-white shadow-float",
        // Phone: slim sheet above the tab bar (h-16 + safe area), leaving the right edge free for the floating chat button.
        // Desktop: small card, bottom-left corner (chat is bottom-right).
        "right-20 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 p-3",
        "md:right-auto md:bottom-6 md:left-6 md:w-80 md:p-4",
        "motion-safe:animate-[kb-welcome-in_220ms_ease-out]",
      )}
    >
      <div className="flex items-start gap-3">
        <span className="hidden size-10 shrink-0 items-center justify-center rounded-full bg-promo-50 text-promo-700 md:flex">
          <Gift className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="pr-6 text-sm font-bold text-ink-900 md:text-base">
            {offer.headline}
          </h2>
          <p className="mt-0.5 line-clamp-2 text-xs text-ink-600 md:line-clamp-none md:text-sm">{offer.body}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span data-testid="welcome-offer-code" className="rounded-lg border border-dashed border-brand-400 bg-brand-50 px-2.5 py-1 font-mono text-sm font-bold tracking-widest text-brand-800">
              {offer.couponCode}
            </span>
            <button
              type="button"
              onClick={copyCode}
              aria-label={pick("কুপন কোড কপি করুন", "Copy coupon code")}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-ink-200 px-2.5 text-xs font-medium text-ink-800 transition hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none"
            >
              {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
              {copied ? pick("কপি হয়েছে", "Copied") : pick("কপি", "Copy")}
            </button>
            <Link
              href="/categories"
              prefetch={false}
              onClick={() => setOpen(false)}
              className="inline-flex min-h-9 items-center rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white transition hover:bg-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              {pick("কেনাকাটা করুন", "Shop now")}
            </Link>
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setOpen(false)}
        aria-label={pick("অফার বন্ধ করুন", "Close offer")}
        data-testid="welcome-offer-close"
        className="absolute top-1.5 right-1.5 flex size-9 items-center justify-center rounded-full text-ink-500 transition hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none"
      >
        <X className="size-4" aria-hidden />
      </button>
      <style>{`@keyframes kb-welcome-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}`}</style>
    </section>
  );
}
