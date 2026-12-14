"use client";

import { useState } from "react";
import { X } from "lucide-react";

export function AnnouncementBar() {
  const [open, setOpen] = useState(true);
  if (!open) return null;

  return (
    <div className="relative bg-brand-800 text-white">
      <div className="container-page flex items-center justify-center gap-2 py-2 pr-10 text-center text-xs sm:text-sm">
        <span className="rounded-full bg-promo-500 px-2 py-0.5 text-[11px] font-semibold">নতুন</span>
        <p>
          ১৫০০ টাকার উপরে অর্ডারে <strong className="font-semibold text-promo-100">ফ্রি ডেলিভারি</strong> — ঢাকায় ২৪ ঘণ্টায় পৌঁছে যাবে
        </p>
      </div>
      <button
        type="button"
        onClick={() => setOpen(false)}
        aria-label="ঘোষণা বন্ধ করুন"
        className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-white/80 transition hover:bg-white/10 hover:text-white"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
