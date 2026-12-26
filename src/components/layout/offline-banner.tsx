"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { useLocale } from "@/lib/i18n/use-locale";

/**
 * Tells the shopper the connection dropped, so failed actions are not mistaken for site errors.
 * While offline, in-site links are not followed (the browser would replace the page with its own error screen);
 * the banner explains instead and the loaded page stays usable.
 */
export function OfflineBanner() {
  const online = useOnlineStatus();
  const [blocked, setBlocked] = useState(false);
  const { pick } = useLocale();

  useEffect(() => {
    const reset = () => setBlocked(false);
    window.addEventListener("online", reset);
    return () => window.removeEventListener("online", reset);
  }, []);

  useEffect(() => {
    if (online) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, location.href);
      if (url.origin !== location.origin || url.pathname + url.search === location.pathname + location.search) return;
      event.preventDefault();
      event.stopPropagation();
      setBlocked(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [online]);

  if (online) return null;
  return (
    <div role="status" className="sticky top-0 z-[60] flex items-center justify-center gap-2 bg-ink-900 px-4 py-2 text-center text-sm text-white">
      <WifiOff className="size-4 shrink-0" aria-hidden />
      <span>
        {blocked
          ? pick(
              "ইন্টারনেট সংযোগ নেই, তাই পাতাটি খোলা যায়নি। সংযোগ ফিরে এলে আবার চেষ্টা করুন।",
              "No internet connection, so the page could not open. Try again when you are back online.",
            )
          : pick(
              "আপনি অফলাইনে আছেন। সংযোগ ফিরে এলে আবার চেষ্টা করুন; কার্টের তথ্য এই ডিভাইসে সংরক্ষিত আছে।",
              "You are offline. Try again when you reconnect; your cart is saved on this device.",
            )}
      </span>
    </div>
  );
}
