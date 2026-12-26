"use client";

import type { ReactNode } from "react";
import { useLocale } from "@/lib/i18n/use-locale";

/** Renders Bengali or English text. Lets server components show translated copy without a hook. */
export function LocalizedText({ bn, en }: { bn: string; en: string }) {
  const { pick } = useLocale();
  return <>{pick(bn, en)}</>;
}

/** Text given in both languages, for props that a server component passes to a client component. */
export interface Bilingual {
  bn: string;
  en: string;
}

/** A `<nav>` whose accessible name is given in both languages. */
export function LocalizedNav({ label, className, children }: { label: Bilingual; className?: string; children: ReactNode }) {
  const { pick } = useLocale();
  return (
    <nav aria-label={pick(label.bn, label.en)} className={className}>
      {children}
    </nav>
  );
}
