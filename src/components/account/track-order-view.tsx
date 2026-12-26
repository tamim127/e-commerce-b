"use client";

import { TrackOrderForm } from "./track-order-form";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { useLocale } from "@/lib/i18n/use-locale";

/** Track-order page body. The page file keeps only the metadata. */
export function TrackOrderView() {
  const { pick } = useLocale();
  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={[{ label: pick("হোম", "Home"), href: "/" }, { label: pick("অর্ডার ট্র্যাক করুন", "Track order") }]} />
      <h1 className="mt-3 mb-6 text-3xl font-bold tracking-tight text-ink-900">{pick("অর্ডার ট্র্যাক করুন", "Track your order")}</h1>
      <TrackOrderForm />
    </main>
  );
}
