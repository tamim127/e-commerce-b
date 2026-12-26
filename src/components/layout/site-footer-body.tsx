"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ProductImage } from "@/components/shared/product-image";
import { SITE_CONFIG } from "@/config/site";
import { toBengaliDigits } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import type { MessageKey } from "@/lib/i18n/messages";

export interface FooterCategory {
  id: string;
  slug: string;
  name: string;
  nameEn?: string;
}

const HELP_LINKS: { key: MessageKey; href: string }[] = [
  { key: "footer.about", href: "/about" },
  { key: "footer.contactUs", href: "/contact" },
  { key: "footer.trackOrder", href: "/track-order" },
  { key: "footer.returns", href: "/return-policy" },
  { key: "footer.privacy", href: "/privacy-policy" },
  { key: "footer.terms", href: "/terms" },
];

/** Payment method chips. Brand names are not translated; the rest come from the message table. */
const PAYMENTS: ({ key: MessageKey } | { label: string })[] = [
  { key: "payment.cod" },
  { label: "bKash" },
  { label: "Nagad" },
  { key: "payment.card" },
];

const linkClass = "inline-block py-1 text-ink-200 transition hover:translate-x-0.5 hover:text-white";
const headingClass = "mb-5 border-l-2 border-brand-400 pl-3 text-sm font-semibold tracking-wide text-white";

/**
 * Footer layout and labels. Client component so it can follow the shopper's language. The logo, contact details and
 * social links are server-rendered and passed in as nodes.
 */
export function SiteFooterBody({
  logo,
  contact,
  socials,
  categories,
}: {
  logo: ReactNode;
  contact: ReactNode;
  socials: ReactNode;
  categories: FooterCategory[];
}) {
  const { locale, t } = useLocale();
  const year = locale === "en" ? String(SITE_CONFIG.copyrightYear) : toBengaliDigits(SITE_CONFIG.copyrightYear);
  const categoryName = (c: FooterCategory) => (locale === "en" && c.nameEn ? c.nameEn : c.name);

  return (
    <footer className="relative isolate mt-20 overflow-hidden pb-[calc(4.5rem+env(safe-area-inset-bottom))] text-ink-200 md:pb-0">
      <ProductImage src="/brand/footer-bg.jpg" alt="" fallback={null} fill sizes="100vw" quality={75} className="-z-20 object-cover object-center" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/70 via-black/55 to-black/85" aria-hidden />
      <div className="container-page pt-16 pb-6">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.3fr_1fr_1fr_1.2fr] lg:gap-x-10">
          <div className="col-span-2 space-y-5 lg:col-span-1">
            {logo}
            <p className="max-w-xs text-sm leading-relaxed text-ink-200">{t("footer.tagline")}</p>
            {socials}
          </div>

          <div className="hidden lg:block">
            <h2 className={headingClass}>{t("footer.categories")}</h2>
            <ul className="space-y-2.5 text-sm">
              {categories.map((category) => (
                <li key={category.id}>
                  <Link prefetch={false} href={`/category/${category.slug}`} className={linkClass}>
                    {categoryName(category)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-2 lg:col-span-1">
            <h2 className={headingClass}>{t("footer.help")}</h2>
            <ul className="space-y-2.5 text-sm">
              {HELP_LINKS.map((link) => (
                <li key={link.href}>
                  <Link prefetch={false} href={link.href} className={linkClass}>
                    {t(link.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-2 lg:col-span-1">
            <h2 className={headingClass}>{t("footer.contact")}</h2>
            {contact}
            <p className="mt-6 mb-2.5 text-xs font-semibold uppercase tracking-wider text-ink-300">{t("footer.payment")}</p>
            <ul className="flex flex-wrap gap-2">
              {PAYMENTS.map((payment) => (
                <li key={"key" in payment ? payment.key : payment.label} className="rounded-md border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
                  {"key" in payment ? t(payment.key) : payment.label}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-white/15 pt-6 text-xs text-ink-300 sm:flex-row sm:items-center sm:justify-between">
          <p>{t("footer.copyright", { year, name: locale === "en" ? "KroyBela" : SITE_CONFIG.name })}</p>
          <p>{t("footer.location")}</p>
        </div>
      </div>
    </footer>
  );
}
