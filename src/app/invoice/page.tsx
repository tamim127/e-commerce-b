import type { Metadata } from "next";
import { InvoiceDocument } from "@/components/invoice/invoice-document";

export const metadata: Metadata = {
  title: "ইনভয়েস",
  description: "অর্ডারের ইনভয়েস প্রিন্ট করুন।",
  robots: { index: false, follow: false },
};

// The order number and the guest token are read in the browser: render on the request, not at build time.
export const instant = false;

export default async function InvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string | string[] }>;
}) {
  const { order } = await searchParams;
  const orderNumber = (Array.isArray(order) ? order[0] : order)?.trim() ?? "";
  return (
    <main className="mx-auto min-h-dvh bg-ink-50 px-4 py-8 print:bg-white print:p-0">
      <InvoiceDocument orderNumber={orderNumber} />
    </main>
  );
}
