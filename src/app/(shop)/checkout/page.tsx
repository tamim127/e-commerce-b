import type { Metadata } from "next";
import { CheckoutView } from "@/components/checkout/checkout-view";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { LocalizedText } from "@/components/shared/localized-text";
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
      <Breadcrumb items={[{ label: { bn: "হোম", en: "Home" }, href: "/" }, { label: { bn: "কার্ট", en: "Cart" }, href: "/cart" }, { label: { bn: "চেকআউট", en: "Checkout" } }]} />
      <h1 className="mt-3 mb-6 text-3xl font-bold tracking-tight text-ink-900"><LocalizedText bn="চেকআউট" en="Checkout" /></h1>
      <CheckoutView products={products} />
    </main>
  );
}
