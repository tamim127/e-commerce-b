"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { IS_DEMO } from "@/config/app-mode";
import { SITE_CONFIG } from "@/config/site";
import { invoiceApi, type InvoiceView } from "@/lib/api/features-a08";
import { amountInBanglaWords } from "@/lib/bangla-words";
import { formatDateBn } from "@/lib/date";
import { formatCount, formatPrice } from "@/lib/format";
import { encodeQr, qrSvgPath } from "@/lib/qr";
import { readOrderToken } from "@/services/checkout.service";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { useAuthReady } from "@/hooks/use-auth-ready";
import { useAuthStore } from "@/stores/auth-store";

type LoadState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "ready"; invoice: InvoiceView };

/**
 * Feature #18: printable invoice. Signed-in owners read it with their session cookie; a guest reads it with the
 * order token kept in this tab's sessionStorage (never in the URL). The API supplies the lines, totals, shop
 * facts, the amount in Bangla words and the tracking URL; the QR code is drawn here from that URL. The route sits
 * outside the shop layout, so no site header or footer prints; the toolbar is hidden with `print:hidden`.
 */
export function InvoiceDocument({ orderNumber }: { orderNumber: string }) {
  const hydrated = useIsHydrated();
  const ready = useAuthReady();
  const signedIn = useAuthStore((s) => s.status === "authenticated");
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    if (IS_DEMO || !hydrated || !ready || !orderNumber) return;
    const controller = new AbortController();
    const token = signedIn ? undefined : readOrderToken(orderNumber);
    invoiceApi
      .get(orderNumber, token, { signal: controller.signal })
      .then((invoice) => {
        setState(
          invoice ? { status: "ready", invoice } : { status: "unavailable" },
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "unavailable" });
      });
    return () => controller.abort();
  }, [hydrated, ready, orderNumber, signedIn]);

  if (IS_DEMO || state.status === "unavailable")
    return <Unavailable orderNumber={orderNumber} signedIn={signedIn} />;
  if (!hydrated || state.status === "loading")
    return <LoadingSkeleton className="mx-auto h-[70vh] max-w-3xl" />;

  return <Invoice invoice={state.invoice} />;
}

function Unavailable({
  orderNumber,
  signedIn,
}: {
  orderNumber: string;
  signedIn: boolean;
}) {
  return (
    <EmptyState
      headingLevel={1}
      title="ইনভয়েস এখন পাওয়া যাচ্ছে না"
      description="ইনভয়েস দেখতে অর্ডারের মালিক হিসেবে লগইন করুন, অথবা একই ব্রাউজারে অর্ডার করার পর এই পাতাটি খুলুন।"
      action={
        <Button
          render={
            <Link
              href={
                signedIn
                  ? "/account/orders"
                  : `/track-order?order=${encodeURIComponent(orderNumber)}`
              }
            />
          }
          variant="outline"
        >
          অর্ডারে ফিরে যান
        </Button>
      }
    />
  );
}

function Invoice({ invoice }: { invoice: InvoiceView }) {
  const shopName = invoice.shop?.name || SITE_CONFIG.name;
  const words =
    invoice.amountInWordsBn ?? amountInBanglaWords(invoice.amountDue);
  const addr = invoice.shippingAddress;
  const placed = invoice.placedAt || invoice.invoiceDate;

  return (
    <article className="mx-auto max-w-3xl rounded-3xl bg-white p-6 text-ink-900 shadow-sm sm:p-10 print:max-w-none print:rounded-none print:p-0 print:shadow-none">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button render={<Link href="/account/orders" />} variant="outline">
          অর্ডারে ফিরে যান
        </Button>
        <Button
          onClick={() => window.print()}
          className="gap-2 bg-brand-600 text-white hover:bg-brand-700"
        >
          <Printer className="size-4" aria-hidden />
          প্রিন্ট করুন
        </Button>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-6 border-b border-ink-200 pb-6">
        <div>
          <p className="text-2xl font-bold">{shopName}</p>
          {invoice.shop?.address ? (
            <p className="mt-1 text-sm text-ink-600">{invoice.shop.address}</p>
          ) : null}
          {invoice.shop?.phone ? (
            <p className="text-sm text-ink-600">ফোন: {invoice.shop.phone}</p>
          ) : null}
          {invoice.shop?.email ? (
            <p className="text-sm text-ink-600">ইমেইল: {invoice.shop.email}</p>
          ) : null}
        </div>
        <div className="text-right text-sm">
          <p className="text-lg font-bold">ইনভয়েস</p>
          <p className="font-mono">{invoice.invoiceNumber}</p>
          {placed ? (
            <p className="text-ink-600">তারিখ: {formatDateBn(placed)}</p>
          ) : null}
          <p className="text-ink-600">
            অর্ডার: <span className="font-mono">{invoice.orderNumber}</span>
          </p>
        </div>
      </header>

      <section className="grid gap-6 py-6 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
            গ্রাহক ও ডেলিভারি ঠিকানা
          </p>
          <p className="mt-1 font-semibold">{addr.fullName}</p>
          <p className="text-ink-700">{addr.phone}</p>
          <p className="text-ink-700">
            {[addr.addressLine, addr.upazila, addr.district, addr.division]
              .filter(Boolean)
              .join(", ")}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
            পেমেন্ট ও ডেলিভারি
          </p>
          <p className="mt-1 text-ink-700">{invoice.paymentMethodLabel}</p>
          {invoice.paymentStatusLabel ? (
            <p className="text-ink-700">
              অবস্থা: {invoice.paymentStatusLabel}
            </p>
          ) : null}
          {invoice.shippingMethod ? (
            <p className="text-ink-700">ডেলিভারি: {invoice.shippingMethod}</p>
          ) : null}
        </div>
      </section>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-ink-300 text-left text-ink-600">
            <th scope="col" className="py-2 font-semibold">
              পণ্য
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              পরিমাণ
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              দাম
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              মোট
            </th>
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((line, index) => (
            <tr
              key={`${line.sku ?? line.name}-${index}`}
              className="border-b border-ink-100 align-top"
            >
              <td className="py-2">
                {line.name}
                {line.variantLabel ? (
                  <span className="block text-xs text-ink-500">
                    {line.variantLabel}
                  </span>
                ) : null}
              </td>
              <td className="py-2 text-right">{formatCount(line.quantity)}</td>
              <td className="py-2 text-right">{formatPrice(line.unitPrice)}</td>
              <td className="py-2 text-right">{formatPrice(line.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 ml-auto max-w-xs space-y-1.5 text-sm">
        <Total label="সাবটোটাল" value={formatPrice(invoice.subtotal)} />
        {invoice.discount ? (
          <Total
            label={`ছাড়${invoice.couponCode ? ` (${invoice.couponCode})` : ""}`}
            value={`− ${formatPrice(invoice.discount)}`}
          />
        ) : null}
        <Total
          label="ডেলিভারি"
          value={
            invoice.shipping === 0 ? "ফ্রি" : formatPrice(invoice.shipping)
          }
        />
        {invoice.tax ? (
          <Total label="ভ্যাট/কর" value={formatPrice(invoice.tax)} />
        ) : null}
        <div className="flex justify-between border-t border-ink-300 pt-2 text-base font-bold">
          <dt>মোট</dt>
          <dd>{formatPrice(invoice.total)}</dd>
        </div>
        {invoice.amountDue !== invoice.total ? (
          <Total
            label="পরিশোধযোগ্য"
            value={formatPrice(invoice.amountDue)}
          />
        ) : null}
      </div>

      <p
        className="mt-4 text-sm font-medium text-ink-800"
        data-testid="invoice-amount-words"
      >
        কথায়: {words}
      </p>

      <footer className="mt-8 flex flex-wrap items-end justify-between gap-6 border-t border-ink-200 pt-6 text-sm text-ink-600">
        <p className="max-w-xs">
          ধন্যবাদ {shopName}-এ কেনাকাটার জন্য। অর্ডার ট্র্যাক করতে QR কোড স্ক্যান
          করুন।
        </p>
        {invoice.trackingUrl ? <TrackingQr url={invoice.trackingUrl} /> : null}
      </footer>
    </article>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-ink-600">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

/** Tracking QR (own encoder in lib/qr.ts). Renders nothing when the URL does not fit a version 10 symbol. */
function TrackingQr({ url }: { url: string }) {
  const drawn = useMemo(() => {
    try {
      const qr = encodeQr(url);
      return { size: qr.size, d: qrSvgPath(qr, 0) };
    } catch {
      return null;
    }
  }, [url]);
  if (!drawn) return null;
  const quiet = 4;
  const side = drawn.size + quiet * 2;
  return (
    <figure className="text-center">
      <svg
        viewBox={`0 0 ${side} ${side}`}
        width={132}
        height={132}
        role="img"
        aria-label="অর্ডার ট্র্যাকিং QR কোড"
        shapeRendering="crispEdges"
      >
        <rect width={side} height={side} fill="#fff" />
        <path
          d={drawn.d}
          transform={`translate(${quiet} ${quiet})`}
          fill="#000"
        />
      </svg>
      <figcaption className="mt-1 text-xs text-ink-500">
        অর্ডার ট্র্যাক
      </figcaption>
    </figure>
  );
}
