import Link from "next/link";
import { SITE_CONFIG } from "@/config/site";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("group flex shrink-0 items-center gap-2", className)} aria-label={`${SITE_CONFIG.name} — হোমপেজ`}>
      <span className="flex size-9 items-center justify-center rounded-xl bg-brand-600 text-lg font-bold text-white shadow-sm transition group-hover:bg-brand-700">
        ব
      </span>
      <span className="leading-none">
        <span className="block text-lg font-bold tracking-tight text-ink-900">{SITE_CONFIG.name}</span>
        <span className="mt-0.5 block text-[10px] font-medium tracking-wider text-ink-500 uppercase">{SITE_CONFIG.nameEn}</span>
      </span>
    </Link>
  );
}
