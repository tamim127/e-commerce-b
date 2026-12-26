"use client";

import { useLocale } from "@/lib/i18n/use-locale";

/** One social-network link in the footer. Client component only so the accessible name follows the language. */
export function SocialLink({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  const { pick } = useLocale();
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={pick(`${label} পেজ`, `${label} page`)}
      className="flex size-10 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:border-transparent hover:bg-brand-600"
    >
      {children}
    </a>
  );
}
