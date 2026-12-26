"use client";

import { useLocale } from "@/lib/i18n/use-locale";
import { useLocaleStore } from "@/stores/locale-store";

/** Switches the storefront between Bengali and English. The choice is saved in this browser. */
export function LocaleToggle() {
  const { locale, t } = useLocale();
  const setLocale = useLocaleStore((s) => s.setLocale);
  const next = locale === "bn" ? "en" : "bn";

  return (
    <button
      type="button"
      onClick={() => setLocale(next)}
      // The visible word is the accessible name (WCAG 2.5.3); the longer hint is a tooltip. lang lets screen readers say it right.
      title={t("nav.switchLanguageLabel")}
      lang={next === "en" ? "en" : "bn"}
      className="rounded-full border border-ink-200 px-3 py-1 text-xs font-semibold text-ink-700 transition hover:border-brand-400 hover:text-brand-700"
    >
      {t("nav.switchLanguage")}
    </button>
  );
}
