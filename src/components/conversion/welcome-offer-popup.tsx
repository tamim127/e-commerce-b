"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Copy, Check, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuthStore } from "@/stores/auth-store";
import { markShown, readLastShown, shouldShowWelcomeOffer, storageAvailable } from "@/lib/conversion/welcome-offer";
import { useFeatureSettings } from "./use-feature-settings";

/** Delay after the page is idle, so the popup never competes with the first paint or the LCP image. */
const SHOW_DELAY_MS = 4000;

function localStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Welcome offer popup (Features v2 #2). Guests only, at most once every 7 days, never on checkout/account/admin.
 * The coupon itself is validated by the server at checkout; this popup only shows the owner's code.
 * Loaded lazily (see storefront-extras.tsx). Focus is trapped and Esc closes (base-ui Dialog).
 */
export default function WelcomeOfferPopup() {
  const pathname = usePathname();
  const { settings, ready } = useFeatureSettings();
  const signedIn = useAuthStore((s) => s.user !== null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const offer = settings.welcomeOffer;

  useEffect(() => {
    if (!ready) return;
    const storage = localStore();
    const eligible = shouldShowWelcomeOffer({
      pathname,
      enabled: offer.enabled,
      couponCode: offer.couponCode,
      signedIn,
      lastShownAt: readLastShown(storage),
      now: Date.now(),
    });
    // Blocked storage would repeat the popup on every page: then it stays off.
    if (!eligible || !storageAvailable(storage)) return;
    const timer = window.setTimeout(() => {
      if (markShown(storage, Date.now())) setOpen(true);
    }, SHOW_DELAY_MS);
    return () => window.clearTimeout(timer);
    // Only the first decision per page load matters; later route changes do not re-open the popup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (!offer.enabled || !offer.couponCode) return null;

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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent data-testid="welcome-offer" className="sm:max-w-md">
        <DialogHeader>
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-promo-50 text-promo-700">
            <Gift className="size-6" aria-hidden />
          </span>
          <DialogTitle className="text-center text-lg font-bold text-ink-900">{offer.headline}</DialogTitle>
          <DialogDescription className="text-center text-sm text-ink-600">{offer.body}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-brand-400 bg-brand-50 px-4 py-3">
          <span className="text-xs text-ink-600">কুপন কোড</span>
          <span data-testid="welcome-offer-code" className="font-mono text-lg font-bold tracking-widest text-brand-800">
            {offer.couponCode}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={copyCode} className="h-10 gap-1.5" aria-label="কুপন কোড কপি করুন">
            {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {copied ? "কপি হয়েছে" : "কপি"}
          </Button>
        </div>
        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button render={<Link href="/categories" prefetch={false} onClick={() => setOpen(false)} />} className="h-11 w-full bg-brand-600 text-white hover:bg-brand-700">
            কেনাকাটা শুরু করুন
          </Button>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)} className="h-11 w-full">
            পরে দেখব
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

