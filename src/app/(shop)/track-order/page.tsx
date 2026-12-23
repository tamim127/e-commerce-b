import type { Metadata } from "next";
import { TrackOrderForm } from "@/components/account/track-order-form";
import { Breadcrumb } from "@/components/shared/breadcrumb";

export const metadata: Metadata = {
  title: "অর্ডার ট্র্যাক করুন",
  description: "অর্ডার নম্বর ও মোবাইল নম্বর দিয়ে আপনার অর্ডারের অবস্থা দেখুন।",
  robots: { index: false, follow: false },
};

export default function TrackOrderPage() {
  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={[{ label: "হোম", href: "/" }, { label: "অর্ডার ট্র্যাক করুন" }]} />
      <h1 className="mt-3 mb-6 text-3xl font-bold tracking-tight text-ink-900">অর্ডার ট্র্যাক করুন</h1>
      <TrackOrderForm />
    </main>
  );
}
