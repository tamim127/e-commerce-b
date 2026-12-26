import type { Metadata } from "next";
import { WishlistView } from "@/components/wishlist/wishlist-view";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { LocalizedText } from "@/components/shared/localized-text";
import { getAllProducts } from "@/services/catalog.service";

export const metadata: Metadata = {
  title: "উইশলিস্ট",
  description: "আপনার পছন্দের পণ্যগুলো এক জায়গায় সংরক্ষণ করুন।",
  robots: { index: false, follow: false },
};

export default async function WishlistPage() {
  const products = await getAllProducts();
  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={[{ label: { bn: "হোম", en: "Home" }, href: "/" }, { label: { bn: "উইশলিস্ট", en: "Wishlist" } }]} />
      <h1 className="mt-3 mb-6 text-3xl font-bold tracking-tight text-ink-900"><LocalizedText bn="আমার উইশলিস্ট" en="My wishlist" /></h1>
      <WishlistView products={products} />
    </main>
  );
}
