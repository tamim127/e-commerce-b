"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { OrderAddress } from "@/lib/admin/sales-types";
import { codAmountOf, qrPath, shopDisplayName, type InvoiceData } from "@/lib/admin/v2";
import { useApiQuery } from "@/lib/admin/use-api";
import { useAdminI18n } from "../admin-i18n";
import { ErrorState, LoadingState } from "../ui";

/** Page setup for printing: A4 for the invoice, 100 x 150 mm for the delivery label (Chromium named pages). */
const PRINT_CSS = `
@page invoice { size: A4; margin: 12mm; }
@page label { size: 100mm 150mm; margin: 4mm; }
.print-invoice { page: invoice; }
.print-label { page: label; }
@media print {
  html, body { background: #fff !important; }
}
`;

type Kind = "invoice" | "label";

export function OrderPrintScreen({ kind }: { kind: Kind }) {
  const params = useParams<{ orderNumber: string }>();
  const orderNumber = decodeURIComponent(params.orderNumber ?? "");
  const { data, error, loading, reload } = useApiQuery<InvoiceData>(orderNumber ? `/admin/orders/${encodeURIComponent(orderNumber)}/invoice` : null);
  const { pick } = useAdminI18n();

  return (
    <div className="min-h-dvh bg-white text-ink-900">
      <style>{PRINT_CSS}</style>
      <div className="print:hidden mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 p-4">
        <Link href={`/admin/orders/${encodeURIComponent(orderNumber)}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft aria-hidden /> {pick("অর্ডারে ফিরুন", "Back to order")}
        </Link>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/admin/print/${kind === "invoice" ? "label" : "invoice"}/${encodeURIComponent(orderNumber)}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {kind === "invoice" ? pick("ডেলিভারি লেবেল", "Delivery label") : pick("ইনভয়েস", "Invoice")}
          </Link>
          <button type="button" onClick={() => window.print()} disabled={!data} className={buttonVariants({ size: "sm" })}>
            <Printer aria-hidden /> {pick("প্রিন্ট করুন", "Print")}
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 pb-10">
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data || loading ? (
          <LoadingState />
        ) : kind === "invoice" ? (
          <InvoiceDocument data={data} />
        ) : (
          <LabelDocument data={data} />
        )}
      </div>
    </div>
  );
}

function addressLines(a: OrderAddress | null, postcodeLabel: string): string[] {
  if (!a) return [];
  return [a.addressLine, [a.upazila, a.district, a.division].filter(Boolean).join(", "), a.postalCode ? `${postcodeLabel} ${a.postalCode}` : ""].filter(Boolean);
}

function QrCode({ value }: { value: string }) {
  const { pick } = useAdminI18n();
  const { size, d } = qrPath(value);
  return (
    <figure className="flex flex-col items-center gap-1">
      <svg role="img" aria-label={pick("অর্ডার ট্র্যাক করার QR কোড", "QR code to track the order")} viewBox={`0 0 ${size + 8} ${size + 8}`} className="size-28" shapeRendering="crispEdges">
        <rect width={size + 8} height={size + 8} fill="#fff" />
        <path transform="translate(4 4)" d={d} fill="#000" />
      </svg>
      <figcaption className="max-w-[12rem] break-all text-center text-[10px] text-ink-600">{value}</figcaption>
    </figure>
  );
}

function InvoiceDocument({ data }: { data: InvoiceData }) {
  const { pick, locale, count, taka, dateTime } = useAdminI18n();
  // The amount-in-words lines come from the server in Bengali only.
  const showWords = locale === "bn";
  return (
    <article className="print-invoice flex flex-col gap-6 text-sm">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-ink-200 pb-4">
        <div>
          <h1 className="text-xl font-bold">{shopDisplayName(data.shop)}</h1>
          {data.shop.address ? <p className="text-ink-600">{data.shop.address}</p> : null}
          <p className="text-ink-600">{[data.shop.phone, data.shop.email].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">{pick("ইনভয়েস", "Invoice")}</p>
          <p>
            {pick("নম্বর", "No.")}: <span className="font-mono">{data.invoiceNumber}</span>
          </p>
          <p>
            {pick("তারিখ", "Date")}: {dateTime(data.invoiceDate)}
          </p>
          <p>
            {pick("অর্ডার", "Order")}: <span className="font-mono">{data.orderNumber}</span>
          </p>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <h2 className="mb-1 font-semibold">{pick("গ্রাহক", "Customer")}</h2>
          <p>{data.customer.fullName}</p>
          <p>{data.customer.phone}</p>
          <p>{data.customer.email}</p>
        </div>
        <div>
          <h2 className="mb-1 font-semibold">{pick("ডেলিভারি ঠিকানা", "Delivery address")}</h2>
          {data.shippingAddress ? (
            <>
              <p>{data.shippingAddress.fullName}</p>
              {addressLines(data.shippingAddress, pick("পোস্টকোড", "Postcode")).map((line) => (
                <p key={line}>{line}</p>
              ))}
            </>
          ) : (
            <p className="text-ink-500">{pick("ডেলিভারি ঠিকানা নেই", "No delivery address")}</p>
          )}
        </div>
      </section>

      <p className="text-ink-700">
        {pick("ডেলিভারি", "Delivery")}: {data.shippingMethod} · {pick("পেমেন্ট", "Payment")}: {data.payment.methodLabel} ({data.payment.statusLabel}) ·{" "}
        {pick("অবস্থা", "Status")}: {data.order.statusLabel}
      </p>

      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{pick("পণ্যের তালিকা", "Product list")}</caption>
        <thead>
          <tr className="border-b border-ink-300">
            <th scope="col" className="py-2 font-semibold">
              {pick("পণ্য", "Product")}
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              {pick("দাম", "Price")}
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              {pick("পরিমাণ", "Qty")}
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              {pick("মোট", "Total")}
            </th>
          </tr>
        </thead>
        <tbody>
          {data.lines.map((l, i) => (
            <tr key={`${l.name}-${i}`} className="border-b border-ink-100 align-top">
              <td className="py-2">
                {l.name}
                {l.variantLabel ? <span className="block text-xs text-ink-500">{l.variantLabel}</span> : null}
                {l.sku ? <span className="block text-xs text-ink-500">SKU: {l.sku}</span> : null}
              </td>
              <td className="py-2 text-right tabular-nums">{taka(l.unitPrice)}</td>
              <td className="py-2 text-right tabular-nums">{count(l.quantity)}</td>
              <td className="py-2 text-right tabular-nums">{taka(l.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-col gap-1">
          {showWords ? <p className="font-semibold">কথায়: {data.amountInWordsBn}</p> : null}
          {data.amountDue > 0 ? (
            <p>
              {pick("বাকি আদায়যোগ্য", "Balance due")}: {taka(data.amountDue)}
              {showWords ? ` (${data.amountDueInWordsBn})` : ""}
            </p>
          ) : null}
          {data.couponCode ? (
            <p>
              {pick("কুপন", "Coupon")}: {data.couponCode}
            </p>
          ) : null}
          {data.note ? (
            <p className="text-ink-600">
              {pick("নোট", "Note")}: {data.note}
            </p>
          ) : null}
        </div>
        <dl className="flex w-full max-w-xs flex-col gap-1 tabular-nums">
          <div className="flex justify-between">
            <dt>{pick("সাবটোটাল", "Subtotal")}</dt>
            <dd>{taka(data.subtotal)}</dd>
          </div>
          {data.discount > 0 ? (
            <div className="flex justify-between">
              <dt>{pick("ছাড়", "Discount")}</dt>
              <dd>− {taka(data.discount)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between">
            <dt>{pick("ডেলিভারি", "Delivery")}</dt>
            <dd>{taka(data.shipping)}</dd>
          </div>
          {data.tax > 0 ? (
            <div className="flex justify-between">
              <dt>{pick("ভ্যাট/কর", "VAT / tax")}</dt>
              <dd>{taka(data.tax)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-ink-300 pt-1 text-base font-bold">
            <dt>{pick("সর্বমোট", "Grand total")}</dt>
            <dd>{taka(data.total)}</dd>
          </div>
        </dl>
      </div>

      <footer className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t border-ink-200 pt-4">
        <p className="max-w-sm text-xs text-ink-600">
          {pick(
            "অর্ডার ট্র্যাক করতে QR কোড স্ক্যান করুন অথবা ওয়েবসাইটের ট্র্যাক অর্ডার পেজে অর্ডার নম্বর দিন।",
            "Scan the QR code to track the order, or enter the order number on the website's track order page.",
          )}
        </p>
        <QrCode value={data.trackingUrl} />
      </footer>
    </article>
  );
}

function LabelDocument({ data }: { data: InvoiceData }) {
  const { pick, locale, taka, dateTime } = useAdminI18n();
  const cod = codAmountOf(data.amountDue);
  const address = data.shippingAddress;
  return (
    <article className="print-label mx-auto flex max-w-sm flex-col gap-3 border border-ink-900 p-3 text-sm">
      <header className="flex items-start justify-between gap-2 border-b border-ink-300 pb-2">
        <div>
          <p className="text-xs text-ink-600">{pick("প্রেরক", "From")}</p>
          <p className="font-semibold">{shopDisplayName(data.shop)}</p>
          {data.shop.phone ? <p className="text-xs">{data.shop.phone}</p> : null}
        </div>
        <p className="font-mono text-base font-bold">{data.orderNumber}</p>
      </header>

      <section>
        <p className="text-xs text-ink-600">{pick("প্রাপক", "To")}</p>
        <p className="text-base font-semibold">{address?.fullName ?? data.customer.fullName}</p>
        <p className="font-mono">{address?.phone ?? data.customer.phone}</p>
        {addressLines(address, pick("পোস্টকোড", "Postcode")).map((line) => (
          <p key={line}>{line}</p>
        ))}
      </section>

      <section className="flex items-center justify-between gap-2 border-t border-ink-300 pt-2">
        <div className="text-xs">
          <p>
            {pick("ডেলিভারি", "Delivery")}: {data.shippingMethod}
          </p>
          <p>
            {pick("পেমেন্ট", "Payment")}: {data.payment.methodLabel}
          </p>
          <p>
            {pick("তারিখ", "Date")}: {dateTime(data.order.placedAt)}
          </p>
        </div>
        <div className="text-right">
          {cod > 0 ? (
            <>
              <p className="text-xs text-ink-600">{pick("সংগ্রহ করতে হবে (COD)", "Collect (COD)")}</p>
              <p className="text-xl font-bold tabular-nums">{taka(cod)}</p>
            </>
          ) : (
            <p className="text-xs font-semibold">{pick("কোনো টাকা সংগ্রহ নেই", "Nothing to collect")}</p>
          )}
        </div>
      </section>

      {cod > 0 && locale === "bn" ? <p className="text-xs">কথায়: {data.amountDueInWordsBn}</p> : null}
      <div className="flex justify-center">
        <QrCode value={data.trackingUrl} />
      </div>
    </article>
  );
}
