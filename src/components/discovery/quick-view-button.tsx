"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Eye } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n/use-locale";

// Dialog, variant picker and the product request load only when a shopper asks for a quick view.
const QuickViewDialog = dynamic(() => import("./quick-view-dialog").then((m) => m.QuickViewDialog), { ssr: false });

/** Eye button on a product card that opens the quick view dialog (#11). */
export function QuickViewButton({ slug, productName, className }: { slug: string; productName: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { pick } = useLocale();

  return (
    <>
      <button
        type="button"
        data-testid="quick-view-button"
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
        onPointerEnter={() => setMounted(true)}
        aria-haspopup="dialog"
        aria-label={pick(`${productName} — দ্রুত দেখুন`, `Quick view: ${productName}`)}
        title={pick("দ্রুত দেখুন", "Quick view")}
        className={cn(
          "relative flex size-9 items-center justify-center rounded-full bg-white/95 text-ink-600 shadow-sm transition before:absolute before:-inset-1 before:content-[''] hover:text-brand-700",
          "pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100 focus-visible:opacity-100",
          className,
        )}
      >
        <Eye className="size-4" aria-hidden />
      </button>
      {mounted ? <QuickViewDialog slug={slug} open={open} onOpenChange={setOpen} /> : null}
    </>
  );
}
