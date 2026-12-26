"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatPrice, toBengaliDigits } from "@/lib/format";
import type { CartTotals } from "@/lib/cart";
import { formatCount } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import { FreeDeliveryProgress } from "@/components/conversion/free-delivery-progress";

/** deliveryAtCheckout: production, where delivery is priced by the API for the chosen address and method. */
export function CartSummary({ totals, deliveryAtCheckout = false, blocked = false }: { totals: CartTotals; deliveryAtCheckout?: boolean; blocked?: boolean }) {
  const { locale, pick } = useLocale();
  const money = (amount: number) => formatPrice(amount, { bengaliDigits: locale === "en" ? false : undefined });
  const fmtCount = (n: number) => (locale === "en" ? new Intl.NumberFormat("en-IN").format(n) : formatCount(n));
  return (
    <section aria-labelledby="summary-title" className="rounded-2xl glass p-5 ">
      <h2 id="summary-title" className="text-base font-bold text-ink-900">{pick("অর্ডার সারাংশ", "Order summary")}</h2>

      <FreeDeliveryProgress subtotal={totals.subtotal} className="mt-3" />

      <dl className="mt-4 space-y-2.5 text-sm">
        <Row
          label={pick(`সাবটোটাল (${formatCount(totals.itemCount)}টি পণ্য)`, `Subtotal (${fmtCount(totals.itemCount)} ${totals.itemCount === 1 ? "item" : "items"})`)}
          value={money(totals.subtotal)}
        />
        <Row
          label={pick("ছাড়", "Discount")}
          value={totals.discount > 0 ? `− ${money(totals.discount)}` : locale === "en" ? "0" : toBengaliDigits("০")}
          valueClass={totals.discount > 0 ? "text-brand-700" : undefined}
        />
        {deliveryAtCheckout ? (
          <Row label={pick("ডেলিভারি চার্জ", "Delivery charge")} value={pick("চেকআউটে হিসাব হবে", "Calculated at checkout")} valueClass="text-ink-600" />
        ) : (
          <Row
            label={pick("ডেলিভারি চার্জ", "Delivery charge")}
            value={totals.delivery === 0 ? pick("ফ্রি", "Free") : money(totals.delivery)}
            valueClass={totals.delivery === 0 ? "text-brand-700" : undefined}
          />
        )}
      </dl>

      <div className="mt-4 flex items-center justify-between border-t border-ink-100 pt-4">
        <span className="font-semibold text-ink-900">{pick("মোট", "Total")}</span>
        <span className="text-xl font-bold text-ink-900" aria-live="polite">{money(totals.total)}</span>
      </div>

      <Button
        render={<Link href="/checkout" />}
        disabled={totals.itemCount === 0 || blocked}
        className="mt-5 h-12 w-full bg-brand-600 text-base text-white hover:bg-brand-700"
      >
        {pick("চেকআউটে যান", "Go to checkout")}
      </Button>
      <Link href="/categories" className="mt-3 block text-center text-sm font-semibold text-brand-700 hover:underline">
        {pick("কেনাকাটা চালিয়ে যান", "Continue shopping")}
      </Link>
    </section>
  );
}

function Row({ label, value, valueClass }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-ink-600">{label}</dt>
      <dd className={valueClass ?? "font-medium text-ink-900"}>{value}</dd>
    </div>
  );
}
