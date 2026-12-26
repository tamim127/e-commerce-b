"use client";

import { useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { useLocale } from "@/lib/i18n/use-locale";

const KEY = "kroybela-announcement-dismissed";
const EVENT = "kroybela:announcement";

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}
const read = () => {
  try {
    return window.sessionStorage.getItem(KEY) === "1";
  } catch {
    return false; // storage blocked: just show the bar
  }
};

/** Free-delivery announcement. Dismissal is remembered for the browser session. */
export function AnnouncementBar() {
  const dismissed = useSyncExternalStore(subscribe, read, () => false);
  const { pick } = useLocale();
  if (dismissed) return null;

  return (
    <div className="relative bg-brand-800 text-white">
      <div className="container-page flex items-center justify-center gap-2 py-2 pr-10 text-center text-xs sm:text-sm">
        <span className="rounded-full bg-promo-700 px-2 py-0.5 text-[11px] font-semibold">{pick("নতুন", "New")}</span>
        <p className="truncate">
          {pick("১৫০০ টাকার উপরে অর্ডারে", "On orders above ৳1,500")}{" "}
          <strong className="font-semibold text-promo-100">{pick("ফ্রি ডেলিভারি", "free delivery")}</strong>
          <span className="hidden sm:inline">{pick(" — ঢাকায় ২৪ ঘণ্টায় পৌঁছে যাবে", " — arriving in Dhaka within 24 hours")}</span>
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          try {
            window.sessionStorage.setItem(KEY, "1");
          } catch {
            /* storage blocked: the bar simply reappears next time */
          }
          window.dispatchEvent(new Event(EVENT));
        }}
        aria-label={pick("ঘোষণা বন্ধ করুন", "Dismiss announcement")}
        className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-white/80 transition hover:bg-white/10 hover:text-white"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
