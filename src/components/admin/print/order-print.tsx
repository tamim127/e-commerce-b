"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { count, dateTime, taka } from "@/lib/admin/format";
import type { OrderAddress } from "@/lib/admin/sales-types";
import { codAmountOf, qrPath, shopDisplayName, type InvoiceData } from "@/lib/admin/v2";
import { useApiQuery } from "@/lib/admin/use-api";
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

  return (
    <div className="min-h-dvh bg-white text-ink-900">
      <style>{PRINT_CSS}</style>
      <div className="print:hidden mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 p-4">
        <Link href={`/admin/orders/${encodeURIComponent(orderNumber)}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft aria-hidden /> অর্ডারে ফিরুন
        </Link>
        <div className="flex flex-wrap gap-2">
          <Link href={`/admin/print/${kind === "invoice" ? "label" : "invoice"}/${encodeURIComponent(orderNumber)}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            {kind === "invoice" ? "ডেলিভারি লেবেল" : "ইনভয়েস"}
          </Link>
          <button type="button" onClick={() => window.print()} disabled={!data} className={buttonVariants({ size: "sm" })}>
            <Printer aria-hidden /> প্রিন্ট করুন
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

function addressLines(a: OrderAddress | null): string[] {
  if (!a) return [];
  return [a.addressLine, [a.upazila, a.district, a.division].filter(Boolean).join(", "), a.postalCode ? `পোস্টকোড ${a.postalCode}` : ""].filter(Boolean);
}

function QrCode({ value }: { value: string }) {
  const { size, d } = qrPath(value);
  return (
    <figure className="flex flex-col items-center gap-1">
      <svg role="img" aria-label="অর্ডার ট্র্যাক করার QR কোড" viewBox={`0 0 ${size + 8} ${size + 8}`} className="size-28" shapeRendering="crispEdges">
        <rect width={size + 8} height={size + 8} fill="#fff" />
        <path transform="translate(4 4)" d={d} fill="#000" />
      </svg>
      <figcaption className="max-w-[12rem] break-all text-center text-[10px] text-ink-600">{value}</figcaption>
    </figure>
  );
}

function InvoiceDocument({ data }: { data: InvoiceData }) {
  return (
    <article className="print-invoice flex flex-col gap-6 text-sm">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-ink-200 pb-4">
        <div>
          <h1 className="text-xl font-bold">{shopDisplayName(data.shop)}</h1>
          {data.shop.address ? <p className="text-ink-600">{data.shop.address}</p> : null}
          <p className="text-ink-600">
            {[data.shop.phone, data.shop.email].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">ইনভয়েস</p>
          <p>
            নম্বর: <span className="font-mono">{data.invoiceNumber}</span>
          </p>
          <p>তারিখ: {dateTime(data.invoiceDate)}</p>
          <p>অর্ডার: <span className="font-mono">{data.orderNumber}</span></p>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <h2 className="mb-1 font-semibold">গ্রাহক</h2>
          <p>{data.customer.fullName}</p>
          <p>{data.customer.phone}</p>
          <p>{data.customer.email}</p>
        </div>
        <div>
          <h2 className="mb-1 font-semibold">ডেলিভারি ঠিকানা</h2>
          {data.shippingAddress ? (
            <>
              <p>{data.shippingAddress.fullName}</p>
              {addressLines(data.shippingAddress).map((line) => (
                <p key={line}>{line}</p>
              ))}
            </>
          ) : (
            <p className="text-ink-500">ডেলিভারি ঠিকানা নেই</p>
          )}
        </div>
      </section>

      <p className="text-ink-700">
        ডেলিভারি: {data.shippingMethod} · পেমেন্ট: {data.payment.methodLabel} ({data.payment.statusLabel}) · অবস্থা: {data.order.statusLabel}
      </p>

      <table className="w-full border-collapse text-left">
        <caption className="sr-only">পণ্যের তালিকা</caption>
        <thead>
          <tr className="border-b border-ink-300">
            <th scope="col" className="py-2 font-semibold">পণ্য</th>
            <th scope="col" className="py-2 text-right font-semibold">দাম</th>
            <th scope="col" className="py-2 text-right font-semibold">পরিমাণ</th>
            <th scope="col" className="py-2 text-right font-semibold">মোট</th>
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
          <p className="font-semibold">কথায়: {data.amountInWordsBn}</p>
          {data.amountDue > 0 ? <p>বাকি আদায়যোগ্য: {taka(data.amountDue)} ({data.amountDueInWordsBn})</p> : null}
          {data.couponCode ? <p>কুপন: {data.couponCode}</p> : null}
          {data.note ? <p className="text-ink-600">নোট: {data.note}</p> : null}
        </div>
        <dl className="flex w-full max-w-xs flex-col gap-1 tabular-nums">
          <div className="flex justify-between">
            <dt>সাবটোটাল</dt>
            <dd>{taka(data.subtotal)}</dd>
          </div>
          {data.discount > 0 ? (
            <div className="flex justify-between">
              <dt>ছাড়</dt>
              <dd>− {taka(data.discount)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between">
            <dt>ডেলিভারি</dt>
            <dd>{taka(data.shipping)}</dd>
          </div>
          {data.tax > 0 ? (
            <div className="flex justify-between">
              <dt>ভ্যাট/কর</dt>
              <dd>{taka(data.tax)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-ink-300 pt-1 text-base font-bold">
            <dt>সর্বমোট</dt>
            <dd>{taka(data.total)}</dd>
          </div>
        </dl>
      </div>

      <footer className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t border-ink-200 pt-4">
        <p className="max-w-sm text-xs text-ink-600">অর্ডার ট্র্যাক করতে QR কোড স্ক্যান করুন অথবা ওয়েবসাইটের ট্র্যাক অর্ডার পেজে অর্ডার নম্বর দিন।</p>
        <QrCode value={data.trackingUrl} />
      </footer>
    </article>
  );
}

function LabelDocument({ data }: { data: InvoiceData }) {
  const cod = codAmountOf(data.amountDue);
  const address = data.shippingAddress;
  return (
    <article className="print-label mx-auto flex max-w-sm flex-col gap-3 border border-ink-900 p-3 text-sm">
      <header className="flex items-start justify-between gap-2 border-b border-ink-300 pb-2">
        <div>
          <p className="text-xs text-ink-600">প্রেরক</p>
          <p className="font-semibold">{shopDisplayName(data.shop)}</p>
          {data.shop.phone ? <p className="text-xs">{data.shop.phone}</p> : null}
        </div>
        <p className="font-mono text-base font-bold">{data.orderNumber}</p>
      </header>

      <section>
        <p className="text-xs text-ink-600">প্রাপক</p>
        <p className="text-base font-semibold">{address?.fullName ?? data.customer.fullName}</p>
        <p className="font-mono">{address?.phone ?? data.customer.phone}</p>
        {addressLines(address).map((line) => (
          <p key={line}>{line}</p>
        ))}
      </section>

      <section className="flex items-center justify-between gap-2 border-t border-ink-300 pt-2">
        <div className="text-xs">
          <p>ডেলিভারি: {data.shippingMethod}</p>
          <p>পেমেন্ট: {data.payment.methodLabel}</p>
          <p>তারিখ: {dateTime(data.order.placedAt)}</p>
        </div>
        <div className="text-right">
          {cod > 0 ? (
            <>
              <p className="text-xs text-ink-600">সংগ্রহ করতে হবে (COD)</p>
              <p className="text-xl font-bold tabular-nums">{taka(cod)}</p>
            </>
          ) : (
            <p className="text-xs font-semibold">কোনো টাকা সংগ্রহ নেই</p>
          )}
        </div>
      </section>

      {cod > 0 ? <p className="text-xs">কথায়: {data.amountDueInWordsBn}</p> : null}
      <div className="flex justify-center">
        <QrCode value={data.trackingUrl} />
      </div>
    </article>
  );
}
