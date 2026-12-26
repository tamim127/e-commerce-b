"use client";

import { Breadcrumb } from "@/components/shared/breadcrumb";
import { useLocale } from "@/lib/i18n/use-locale";

/** Gift finder page frame: breadcrumb, then the finder (children). */
export function GiftFinderShell({ children }: { children: React.ReactNode }) {
  const { pick } = useLocale();
  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={[{ label: pick("হোম", "Home"), href: "/" }, { label: pick("উপহার খুঁজুন", "Find a gift") }]} />
      {children}
    </main>
  );
}
