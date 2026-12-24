"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Minus, Plus, ShoppingBag, RotateCcw, ShieldCheck, Zap } from "lucide-react";
import { StickyBuyBar } from "@/components/conversion/sticky-buy-bar";
import { DeliveryEstimate } from "@/components/conversion/delivery-estimate";
import { toast } from "@/lib/toast";
import { flyToCart } from "@/components/shared/motion/motion";
import { Button } from "@/components/ui/button";
import { RatingStars } from "@/components/shared/rating-stars";
import { formatCount, toBengaliDigits } from "@/lib/format";
import { defaultSelection, resolveVariant, type VariantSelection } from "@/lib/variants";
import { MAX_QUANTITY, useCartStore } from "@/stores/cart-store";
import type { Product } from "@/types";
import { ProductPrice } from "./product-price";
import { VariantPicker } from "./variant-picker";
import { WishlistButton } from "./wishlist-button";
import { BackInStockAlert } from "./back-in-stock-alert";
import { SaleCountdown, useSaleLive } from "@/components/sale/sale-live";

interface ProductPurchasePanelProps {
  product: Product;
  brandName?: string;
  categoryName?: string;
}

/** Everything the buyer acts on: options, quantity, stock, cart and wishlist. */
export function ProductPurchasePanel({ product, brandName, categoryName }: ProductPurchasePanelProps) {
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const [selection, setSelection] = useState<VariantSelection>(() => defaultSelection(product));
  const [quantity, setQuantity] = useState(1);
  const buyRef = useRef<HTMLDivElement>(null);

  const hasVariants = product.variantOptions.length > 0;
  const variant = resolveVariant(product, selection);
  const incomplete = hasVariants && !variant;
  const stock = variant ? variant.stock : product.stock;
  const outOfStock = stock <= 0;
  const maxQuantity = Math.max(1, Math.min(MAX_QUANTITY, stock));
  const price = variant?.price ?? product.price;
  const compareAt = variant?.compareAtPrice ?? product.compareAtPrice;
  // Running sale (API data): the chosen variant's own list price, or the product's "from" list price before a choice.
  const saleListPrice = product.sale ? (variant ? variant.listPrice : product.sale.listPrice) : undefined;
  const sale = product.sale && saleListPrice && saleListPrice > price ? { listPrice: saleListPrice, endsAt: product.sale.endsAt } : undefined;
  const saleLive = useSaleLive(undefined, sale?.endsAt);
  const barPrice = sale && !saleLive ? sale.listPrice : price;
  const barCompareAt = sale ? (saleLive ? sale.listPrice : undefined) : compareAt;

  function choose(key: string, value: string) {
    setSelection((current) => ({ ...current, [key]: value }));
    setQuantity(1);
  }

  function ensureReady(): boolean {
    if (incomplete) {
      const missing = product.variantOptions.find((o) => !selection[o.key]);
      toast.error(`${missing?.label ?? "অপশন"} বেছে নিন`);
      return false;
    }
    if (outOfStock) {
      toast.error("এই পণ্যটি বর্তমানে স্টকে নেই");
      return false;
    }
    return true;
  }

  function addToCart(event?: React.MouseEvent<HTMLElement>) {
    if (!ensureReady()) return;
    addItem(product.id, variant?.id ?? null, quantity);
    void flyToCart(event?.currentTarget ?? null);
    toast.success("কার্টে যোগ হয়েছে", {
      description: `${product.name} × ${toBengaliDigits(quantity)}`,
      action: { label: "কার্ট দেখুন", onClick: () => router.push("/cart") },
    });
  }

  function buyNow() {
    if (!ensureReady()) return;
    addItem(product.id, variant?.id ?? null, quantity);
    router.push("/checkout");
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-2">
        {brandName || categoryName ? (
          <p className="text-sm font-medium text-brand-700">{brandName ?? categoryName}</p>
        ) : null}
        <h1 className="text-2xl leading-tight font-bold tracking-tight text-ink-900 sm:text-3xl">{product.name}</h1>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <RatingStars rating={product.rating} size="md" />
          <span className="text-ink-500">{formatCount(product.reviewsCount)} টি রিভিউ</span>
        </div>
      </div>

      <div className="rounded-2xl bg-white/50 p-4">
        <ProductPrice price={price} compareAtPrice={compareAt} sale={sale} size="lg" />
        {sale && saleLive ? <SaleCountdown endsAt={sale.endsAt} label="সেল শেষ হতে বাকি" size="sm" className="mt-3 flex-wrap" /> : null}
        <p
          className={
            outOfStock
              ? "mt-2 text-sm font-semibold text-danger"
              : stock <= 5
                ? "mt-2 text-sm font-semibold text-promo-700"
                : "mt-2 text-sm font-semibold text-brand-700"
          }
          role="status"
        >
          {outOfStock
            ? "স্টকে নেই"
            : incomplete
              ? "অপশন বেছে নিলে স্টক দেখা যাবে"
              : stock <= 5
                ? `শুধু ${formatCount(stock)}টি বাকি আছে`
                : `স্টকে আছে (${formatCount(stock)}টি)`}
        </p>
      </div>

      {hasVariants ? <VariantPicker product={product} selection={selection} onChange={choose} /> : null}

      <div className="space-y-2">
        <p className="text-sm font-semibold text-ink-900">পরিমাণ</p>
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-xl border border-ink-200 bg-white/70" role="group" aria-label="পরিমাণ">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              disabled={quantity <= 1 || outOfStock}
              aria-label="পরিমাণ কমান"
              className="flex size-11 items-center justify-center text-ink-700 transition hover:text-brand-700 disabled:opacity-40"
            >
              <Minus className="size-4" aria-hidden />
            </button>
            <output aria-live="polite" className="min-w-10 text-center text-sm font-semibold tabular-nums">
              {toBengaliDigits(quantity)}
            </output>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
              disabled={quantity >= maxQuantity || outOfStock}
              aria-label="পরিমাণ বাড়ান"
              className="flex size-11 items-center justify-center text-ink-700 transition hover:text-brand-700 disabled:opacity-40"
            >
              <Plus className="size-4" aria-hidden />
            </button>
          </div>
          <p className="text-xs text-ink-500">সর্বোচ্চ {toBengaliDigits(maxQuantity)}টি</p>
        </div>
      </div>

      <div ref={buyRef} className="grid grid-cols-2 gap-3">
        <Button type="button" data-testid="add-to-cart" onClick={addToCart} disabled={outOfStock} className="h-12 gap-2 bg-brand-600 text-base text-white hover:bg-brand-700">
          <ShoppingBag className="size-5" aria-hidden />
          কার্টে যোগ করুন
        </Button>
        <Button type="button" onClick={buyNow} disabled={outOfStock} className="h-12 gap-2 bg-promo-700 text-base text-white hover:bg-promo-800">
          <Zap className="size-5" aria-hidden />
          এখনই কিনুন
        </Button>
      </div>
      {/* Feature #16: back-in-stock alert (A08). Only for an out-of-stock product or a chosen out-of-stock variant. */}
      {outOfStock && !incomplete ? <BackInStockAlert productId={product.id} variantId={variant?.id ?? null} /> : null}

      {/* Sticky buy bar (Features v2 #5): shows while these buttons are out of view. Same handlers as above. */}
      <StickyBuyBar
        targetRef={buyRef}
        name={product.name}
        image={product.images?.[0]}
        price={barPrice}
        compareAtPrice={barCompareAt}
        variantLabel={hasVariants && variant ? product.variantOptions.map((o) => selection[o.key]).filter(Boolean).join(" / ") : undefined}
        outOfStock={outOfStock}
        incomplete={incomplete}
        onAdd={() => addToCart()}
        onBuy={buyNow}
      />
      <WishlistButton productId={product.id} productName={product.name} className="w-full" />

      <ul className="grid gap-3 rounded-2xl glass p-4 text-sm text-ink-700">
        <DeliveryEstimate />
        <li className="flex gap-3">
          <RotateCcw className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
          <span>
            <strong className="font-semibold text-ink-900">রিটার্ন:</strong> ৭ দিনের মধ্যে অক্ষত অবস্থায় পণ্য ফেরত দেওয়া যাবে।
          </span>
        </li>
        <li className="flex gap-3">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
          <span>
            <strong className="font-semibold text-ink-900">নিরাপদ পেমেন্ট:</strong> ক্যাশ অন ডেলিভারি, bKash, Nagad ও কার্ড।
          </span>
        </li>
      </ul>
    </div>
  );
}
