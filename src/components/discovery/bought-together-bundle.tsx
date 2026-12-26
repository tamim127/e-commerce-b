"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useMemo, useState, type MouseEvent } from "react";
import { Check, Plus, ShoppingBag } from "lucide-react";
import { ProductImage } from "@/components/shared/product-image";
import { flyToCart } from "@/components/shared/motion/motion";
import { Button } from "@/components/ui/button";
import { bundleLine, bundleTotals } from "@/lib/discovery";
import { formatPrice } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import { localDigits } from "@/components/shared/locale-digits";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { useCartStore } from "@/stores/cart-store";
import type { Product } from "@/types";

interface BoughtTogetherBundleProps {
  /** The open product first, then the suggestions. */
  products: Product[];
  /** "orders": from real co-purchases (API). "suggested": demo same-category picks, labelled as suggestions. */
  source: "orders" | "suggested";
}

/** Bundle picker: tick the items, see the combined price, add them all to the cart in one tap. */
export function BoughtTogetherBundle({ products, source }: BoughtTogetherBundleProps) {
  const router = useRouter();
  const { locale, pick } = useLocale();
  const addItem = useCartStore((s) => s.addItem);
  const lines = useMemo(() => products.map(bundleLine), [products]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(lines.filter((l) => l.purchasable).map((l) => l.product.id)));
  const { total, compareTotal, count } = bundleTotals(lines, selected);
  const purchasableCount = lines.filter((l) => l.purchasable).length;
  const allSelected = count === purchasableCount;
  const title = source === "orders" ? pick("প্রায়ই একসাথে কেনা হয়", "Often bought together") : pick("এর সাথে নিতে পারেন", "You may also like");

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function addSelected(event: MouseEvent<HTMLButtonElement>) {
    const chosen = lines.filter((l) => l.purchasable && selected.has(l.product.id));
    if (chosen.length === 0) return;
    for (const line of chosen) addItem(line.product.id, line.variant?.id ?? null, 1);
    void flyToCart(event.currentTarget);
    toast.success(pick(`${localDigits(chosen.length, locale)}টি পণ্য কার্টে যোগ হয়েছে`, `${localDigits(chosen.length, locale)} products added to cart`), {
      description: chosen.map((l) => l.product.name).join(", "),
      action: { label: pick("কার্ট দেখুন", "View cart"), onClick: () => router.push("/cart") },
    });
  }

  return (
    <section aria-labelledby="bought-together-title" data-testid="bought-together" className="mt-10 rounded-3xl glass p-4 sm:p-6">
      <h2 id="bought-together-title" className="text-xl font-bold tracking-tight text-ink-900 sm:text-2xl">
        {title}
      </h2>
      {source === "suggested" ? <p className="mt-1 text-sm text-ink-500">{pick("একই ধরনের পণ্য থেকে বাছাই করা", "Picked from similar products")}</p> : null}

      <div className="mt-5 flex flex-col gap-6">
        <ol className="flex items-center gap-2 overflow-x-auto pb-1 sm:gap-3" aria-label={pick("পণ্যের সেট", "Product set")}>
          {lines.map((line, i) => (
            <Fragment key={line.product.id}>
              {i > 0 ? (
                <li aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ink-100 text-ink-500">
                  <Plus className="size-4" />
                </li>
              ) : null}
              <li className="shrink-0">
                <Link
                  href={`/product/${line.product.slug}`}
                  tabIndex={i === 0 ? -1 : undefined}
                  aria-hidden={i === 0 ? true : undefined}
                  className={cn(
                    "relative block size-20 overflow-hidden rounded-2xl bg-white/70 ring-2 transition sm:size-24",
                    selected.has(line.product.id) && line.purchasable ? "ring-brand-500" : "opacity-50 ring-transparent",
                  )}
                >
                  <ProductImage src={line.product.images[0]} alt={i === 0 ? "" : line.product.name} fill sizes="96px" className="object-cover" />
                </Link>
              </li>
            </Fragment>
          ))}
        </ol>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="min-w-0">
          <ul className="space-y-2">
            {lines.map((line, i) => {
              const checked = line.purchasable && selected.has(line.product.id);
              const id = `bt-${line.product.id}`;
              return (
                <li key={line.product.id} className="flex items-start gap-3">
                  <input
                    id={id}
                    type="checkbox"
                    checked={checked}
                    disabled={!line.purchasable}
                    onChange={() => toggle(line.product.id)}
                    className="peer sr-only"
                  />
                  <label
                    htmlFor={id}
                    className={cn(
                      "flex min-h-11 flex-1 cursor-pointer items-start gap-3 rounded-xl px-2 py-1.5 transition hover:bg-white/60 peer-focus-visible:outline-2 peer-focus-visible:outline-brand-500",
                      !line.purchasable && "cursor-not-allowed opacity-60",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border-2 transition",
                        checked ? "border-brand-600 bg-brand-600 text-white" : "border-ink-300 bg-white",
                      )}
                    >
                      {checked ? <Check className="size-3.5" strokeWidth={3} /> : null}
                    </span>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="line-clamp-1 font-medium text-ink-900">
                        {i === 0 ? <span className="mr-1 text-brand-700">{pick("এই পণ্য:", "This item:")}</span> : null}
                        {line.product.name}
                      </span>
                      {line.optionLabel ? <span className="block text-xs text-ink-500">{line.optionLabel}</span> : null}
                      {!line.purchasable ? <span className="block text-xs text-danger">{pick("স্টকে নেই", "Out of stock")}</span> : null}
                    </span>
                    <span className="shrink-0 text-right text-sm font-semibold text-ink-900 tabular-nums">
                      {formatPrice(line.price)}
                      {line.compareAtPrice ? <span className="block text-xs font-normal text-ink-500 line-through">{formatPrice(line.compareAtPrice)}</span> : null}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="rounded-2xl bg-white/60 p-4">
          <p className="text-sm text-ink-600">
            {pick(`${localDigits(count, locale)}টি পণ্যের মোট দাম`, `Total for ${localDigits(count, locale)} products`)}
          </p>
          <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2" aria-live="polite">
            <span className="text-2xl font-bold text-ink-900 tabular-nums" data-testid="bought-together-total">
              {formatPrice(total)}
            </span>
            {compareTotal > total ? <span className="text-sm text-ink-500 line-through">{formatPrice(compareTotal)}</span> : null}
          </p>
          <Button
            type="button"
            data-testid="bought-together-add"
            onClick={addSelected}
            disabled={count === 0}
            className="mt-3 h-12 w-full gap-2 bg-brand-600 px-3 text-sm text-white hover:bg-brand-700"
          >
            <ShoppingBag className="size-4 shrink-0" aria-hidden />
            {allSelected
              ? pick("সব একসাথে কার্টে যোগ করুন", "Add all to cart")
              : pick(`${localDigits(count, locale)}টি কার্টে যোগ করুন`, `Add ${localDigits(count, locale)} to cart`)}
          </Button>
          <p className="mt-2 text-xs text-ink-500">{pick("চূড়ান্ত দাম কার্ট ও চেকআউটে হিসাব হবে।", "Final price is calculated in the cart and at checkout.")}</p>
        </div>
        </div>
      </div>
    </section>
  );
}
