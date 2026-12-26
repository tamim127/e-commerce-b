"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { ProductPrice } from "@/components/product/product-price";
import { VariantPicker } from "@/components/product/variant-picker";
import { RatingStars } from "@/components/shared/rating-stars";
import { ProductImage } from "@/components/shared/product-image";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { flyToCart } from "@/components/shared/motion/motion";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { loadQuickViewProduct } from "@/lib/api/features-a13.actions";
import { useLocale } from "@/lib/i18n/use-locale";
import { localCount, localDigits } from "@/components/shared/locale-digits";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { defaultSelection, resolveVariant, type VariantSelection } from "@/lib/variants";
import { useCartStore } from "@/stores/cart-store";
import type { Product } from "@/types";

type State = { status: "loading" } | { status: "error" } | { status: "missing" } | { status: "ready"; product: Product };

/** Quick view (#11): image, price, options and add to cart without leaving the listing. */
export function QuickViewDialog({ slug, open, onOpenChange }: { slug: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const { pick } = useLocale();
  const needsLoad = open && state.status !== "ready" && state.status !== "missing";

  useEffect(() => {
    if (!needsLoad) return;
    let cancelled = false;
    loadQuickViewProduct(slug)
      .then((product) => {
        if (!cancelled) setState(product ? { status: "ready", product } : { status: "missing" });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
    // `attempt` re-runs the request after "আবার চেষ্টা করুন".
  }, [needsLoad, slug, attempt]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="quick-view" className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-0 sm:max-w-3xl">
        {state.status === "ready" ? (
          <QuickViewBody product={state.product} onDone={() => onOpenChange(false)} />
        ) : (
          <div className="grid gap-5 p-5 sm:grid-cols-2" aria-busy={state.status === "loading"}>
            <DialogTitle className="sr-only">{pick("দ্রুত দেখা", "Quick view")}</DialogTitle>
            {state.status === "loading" ? (
              <>
                <LoadingSkeleton className="aspect-square w-full rounded-2xl" />
                <div className="space-y-3">
                  <LoadingSkeleton className="h-6 w-4/5" />
                  <LoadingSkeleton className="h-4 w-2/5" />
                  <LoadingSkeleton className="h-9 w-1/2" />
                  <LoadingSkeleton className="h-12 w-full" />
                  <p className="sr-only" role="status">
                    {pick("লোড হচ্ছে…", "Loading…")}
                  </p>
                </div>
              </>
            ) : (
              <div className="col-span-full py-10 text-center" role="alert">
                <p className="text-base font-semibold text-ink-900">{state.status === "missing" ? pick("পণ্যটি এখন আর পাওয়া যাচ্ছে না।", "This product is no longer available.") : pick("পণ্যের তথ্য আনা যায়নি।", "Could not load the product.")}</p>
                {state.status === "error" ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-4 h-11"
                    onClick={() => {
                      setState({ status: "loading" });
                      setAttempt((n) => n + 1);
                    }}
                  >
                    {pick("আবার চেষ্টা করুন", "Try again")}
                  </Button>
                ) : null}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function QuickViewBody({ product, onDone }: { product: Product; onDone: () => void }) {
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const [selection, setSelection] = useState<VariantSelection>(() => defaultSelection(product));
  const [imageIndex, setImageIndex] = useState(0);
  const { locale, pick } = useLocale();

  const hasVariants = product.variantOptions.length > 0;
  const variant = resolveVariant(product, selection);
  const incomplete = hasVariants && !variant;
  const stock = variant ? variant.stock : product.stock;
  const outOfStock = !incomplete && stock <= 0;
  const price = variant?.price ?? product.price;
  const compareAt = variant?.compareAtPrice ?? product.compareAtPrice;
  // Running sale: same rule as the product page (the chosen variant's list price, or the product's before a choice).
  const saleListPrice = product.sale ? (variant ? variant.listPrice : product.sale.listPrice) : undefined;
  const sale = product.sale && saleListPrice && saleListPrice > price ? { listPrice: saleListPrice, endsAt: product.sale.endsAt } : undefined;
  const images = variant?.image ? [variant.image, ...product.images.filter((src) => src !== variant.image)] : product.images;
  const image = images[imageIndex] ?? images[0];

  function addToCart(event: MouseEvent<HTMLButtonElement>) {
    if (incomplete) {
      const missing = product.variantOptions.find((o) => !selection[o.key]);
      const optionLabel = missing?.label ?? pick("অপশন", "option");
      toast.error(pick(`${optionLabel} বেছে নিন`, `Choose ${optionLabel}`));
      return;
    }
    if (outOfStock) return;
    addItem(product.id, variant?.id ?? null, 1);
    void flyToCart(event.currentTarget);
    toast.success(pick("কার্টে যোগ হয়েছে", "Added to cart"), {
      description: product.name,
      action: { label: pick("কার্ট দেখুন", "View cart"), onClick: () => router.push("/cart") },
    });
    onDone();
  }

  return (
    <div className="grid gap-5 p-4 sm:grid-cols-2 sm:p-5">
      <div className="space-y-3">
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-white/60">
          <ProductImage key={image} src={image} alt={product.name} fill sizes="(min-width: 640px) 360px, 90vw" className="object-cover" />
        </div>
        {images.length > 1 ? (
          <ul className="scrollbar-hide flex gap-2 overflow-x-auto" aria-label={pick("ছবির তালিকা", "Image list")}>
            {images.slice(0, 6).map((src, i) => (
              <li key={src + i} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setImageIndex(i)}
                  aria-pressed={i === imageIndex}
                  aria-label={pick(`ছবি ${localDigits(i + 1, locale)}`, `Image ${localDigits(i + 1, locale)}`)}
                  className={cn("relative block size-14 overflow-hidden rounded-lg border-2 bg-white/70", i === imageIndex ? "border-brand-600" : "border-transparent")}
                >
                  <ProductImage src={src} alt="" fill sizes="56px" className="object-cover" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-col gap-4 pr-6 sm:pr-8">
        <div className="space-y-1.5">
          {product.brandName || product.categoryName ? <p className="text-xs font-medium text-brand-700">{product.brandName || product.categoryName}</p> : null}
          <DialogTitle className="text-xl leading-snug font-bold text-ink-900">{product.name}</DialogTitle>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <RatingStars rating={product.rating} />
            <span className="text-ink-500">{pick(`${localCount(product.reviewsCount, "bn")} টি রিভিউ`, `${localCount(product.reviewsCount, "en")} reviews`)}</span>
          </div>
        </div>

        <div className="rounded-2xl bg-white/50 p-3">
          <ProductPrice price={price} compareAtPrice={compareAt} sale={sale} size="lg" />
          <p role="status" className={cn("mt-1.5 text-sm font-semibold", outOfStock ? "text-danger" : stock <= 5 && !incomplete ? "text-promo-700" : "text-brand-700")}>
            {incomplete
              ? pick("অপশন বেছে নিলে স্টক দেখা যাবে", "Choose options to see stock")
              : outOfStock
                ? pick("স্টকে নেই", "Out of stock")
                : stock <= 5
                  ? pick(`শুধু ${localCount(stock, "bn")}টি বাকি আছে`, `Only ${localCount(stock, "en")} left`)
                  : pick("স্টকে আছে", "In stock")}
          </p>
        </div>

        {product.description ? <DialogDescription className="line-clamp-3 text-sm leading-relaxed text-ink-600">{product.description}</DialogDescription> : null}

        {hasVariants ? <VariantPicker product={product} selection={selection} onChange={(key, value) => setSelection((s) => ({ ...s, [key]: value }))} /> : null}

        <div className="mt-auto grid gap-2 pt-1">
          <Button type="button" data-testid="quick-view-add" onClick={addToCart} disabled={outOfStock} className="h-12 gap-2 bg-brand-600 text-base text-white hover:bg-brand-700">
            <ShoppingBag className="size-5" aria-hidden />
            {outOfStock ? pick("স্টকে নেই", "Out of stock") : pick("কার্টে যোগ করুন", "Add to cart")}
          </Button>
          <Link
            href={`/product/${product.slug}`}
            onClick={onDone}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold text-brand-700 transition hover:bg-brand-50"
          >
            {pick("পুরো বিবরণ দেখুন", "View full details")}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}
