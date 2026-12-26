"use client";

import { useEffect } from "react";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { useLocaleStore, type Locale } from "@/stores/locale-store";
import { translate, type MessageKey } from "./messages";

/**
 * Current language and a translate function. Renders Bengali until the browser has loaded the saved choice, so the
 * server HTML and the first client render always match. Keeps <html lang> in step with the choice.
 */
export function useLocale(): {
  locale: Locale;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  /** Inline pair for short strings: `pick("বাংলা", "English")`. */
  pick: (bn: string, en: string) => string;
} {
  const hydrated = useIsHydrated();
  const stored = useLocaleStore((s) => s.locale);
  const locale: Locale = hydrated ? stored : "bn";

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return {
    locale,
    t: (key, vars) => translate(locale, key, vars),
    pick: (bn, en) => (locale === "en" ? en : bn),
  };
}
