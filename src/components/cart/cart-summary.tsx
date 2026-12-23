import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatPrice, toBengaliDigits } from "@/lib/format";
import type { CartTotals } from "@/lib/cart";
import { formatCount } from "@/lib/format";

/** deliveryAtCheckout: production, where delivery is priced by the API for the chosen address and method. */
export function CartSummary({ totals, deliveryAtCheckout = false, blocked = false }: { totals: CartTotals; deliveryAtCheckout?: boolean; blocked?: boolean }) {
  return (
    <section aria-labelledby="summary-title" className="rounded-2xl glass p-5 ">
      <h2 id="summary-title" className="text-base font-bold text-ink-900">অর্ডার সারাংশ</h2>

      {totals.freeDeliveryRemaining > 0 ? (
        <p className="mt-3 rounded-xl bg-brand-50 px-3 py-2 text-xs text-brand-800">
          আর {formatPrice(totals.freeDeliveryRemaining)} যোগ করলেই ফ্রি ডেলিভারি পাবেন।
        </p>
      ) : null}

      <dl className="mt-4 space-y-2.5 text-sm">
        <Row label={`সাবটোটাল (${formatCount(totals.itemCount)}টি পণ্য)`} value={formatPrice(totals.subtotal)} />
        <Row
          label="ছাড়"
          value={totals.discount > 0 ? `− ${formatPrice(totals.discount)}` : toBengaliDigits("০")}
          valueClass={totals.discount > 0 ? "text-brand-700" : undefined}
        />
        {deliveryAtCheckout ? (
          <Row label="ডেলিভারি চার্জ" value="চেকআউটে হিসাব হবে" valueClass="text-ink-600" />
        ) : (
          <Row label="ডেলিভারি চার্জ" value={totals.delivery === 0 ? "ফ্রি" : formatPrice(totals.delivery)} valueClass={totals.delivery === 0 ? "text-brand-700" : undefined} />
        )}
      </dl>

      <div className="mt-4 flex items-center justify-between border-t border-ink-100 pt-4">
        <span className="font-semibold text-ink-900">মোট</span>
        <span className="text-xl font-bold text-ink-900" aria-live="polite">{formatPrice(totals.total)}</span>
      </div>

      <Button
        render={<Link href="/checkout" />}
        disabled={totals.itemCount === 0 || blocked}
        className="mt-5 h-12 w-full bg-brand-600 text-base text-white hover:bg-brand-700"
      >
        চেকআউটে যান
      </Button>
      <Link href="/categories" className="mt-3 block text-center text-sm font-semibold text-brand-700 hover:underline">
        কেনাকাটা চালিয়ে যান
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
