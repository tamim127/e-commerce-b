"use client";

import { useLocale } from "@/lib/i18n/use-locale";

/**
 * Bengali or English text for server-rendered admin pages (layouts, gates). Server components cannot call
 * useLocale, so they render this small client component with both strings.
 */
export function LocalizedText({ bn, en }: { bn: string; en: string }) {
  const { pick } = useLocale();
  return <>{pick(bn, en)}</>;
}
