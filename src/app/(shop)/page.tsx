import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeSections } from "@/components/home/home-sections";
import { JsonLd } from "@/components/seo/json-ld";
import { SITE_CONFIG } from "@/config/site";

export const metadata: Metadata = {
  title: "হোম",
  description: SITE_CONFIG.description,
};

export default function HomePage() {
  return (
    // kb-reveal-sections: sections below the hero and trust bar fade/rise in as they scroll into view (CSS only).
    <main className="kb-reveal-sections flex-1 pb-4">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Organization",
              name: SITE_CONFIG.name,
              alternateName: SITE_CONFIG.nameEn,
              url: SITE_CONFIG.url,
              logo: `${SITE_CONFIG.url}/brand/kroybela-logo.png`,
              ...(SITE_CONFIG.supportEmail ? { email: SITE_CONFIG.supportEmail } : {}),
              ...(SITE_CONFIG.supportPhone ? { telephone: SITE_CONFIG.supportPhone } : {}),
            },
            {
              "@type": "WebSite",
              name: SITE_CONFIG.name,
              url: SITE_CONFIG.url,
              inLanguage: SITE_CONFIG.locale,
              potentialAction: { "@type": "SearchAction", target: `${SITE_CONFIG.url}/search?q={search_term_string}`, "query-input": "required name=search_term_string" },
            },
          ],
        }}
      />
      <h1 className="sr-only">{SITE_CONFIG.name} — {SITE_CONFIG.tagline}</h1>
      <Suspense fallback={<div className="h-[38rem] w-full animate-pulse bg-ink-200/60" aria-hidden />}>
        <HomeSections />
      </Suspense>
    </main>
  );
}
