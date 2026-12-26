import type { Metadata } from "next";
import { CartView } from "@/components/cart/cart-view";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { LocalizedText } from "@/components/shared/localized-text";
import { getAllProducts } from "@/services/catalog.service";

export const metadata: Metadata = {
  title: "শপিং কার্ট",
  description: "আপনার কার্টের পণ্য, পরিমাণ ও মোট মূল্য দেখুন।",
  robots: { index: false, follow: false },
};

export default async function CartPage() {
  const products = await getAllProducts();
  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={[{ label: { bn: "হোম", en: "Home" }, href: "/" }, { label: { bn: "শপিং কার্ট", en: "Shopping cart" } }]} />
      <h1 className="mt-3 mb-6 text-3xl font-bold tracking-tight text-ink-900"><LocalizedText bn="শপিং কার্ট" en="Shopping cart" /></h1>
      <CartView products={products} />
    </main>
  );
}
