import type { Metadata } from "next";
import { CheckoutView } from "@/components/checkout/checkout-view";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { getAllProducts } from "@/services/catalog.service";

export const metadata: Metadata = {
  title: "চেকআউট",
  description: "ডেলিভারি ঠিকানা, ডেলিভারি ও পেমেন্ট পদ্ধতি বেছে নিয়ে অর্ডার নিশ্চিত করুন।",
  robots: { index: false, follow: false },
};

export default async function CheckoutPage() {
  const products = await getAllProducts();
  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={[{ label: "হোম", href: "/" }, { label: "কার্ট", href: "/cart" }, { label: "চেকআউট" }]} />
      <h1 className="mt-3 mb-6 text-3xl font-bold tracking-tight text-ink-900">চেকআউট</h1>
      <CheckoutView products={products} />
    </main>
  );
}
