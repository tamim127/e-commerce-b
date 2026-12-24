"use client";

import { ProductImage } from "@/components/shared/product-image";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { formatCount, formatPrice, toBengaliDigits } from "@/lib/format";
import type { ResolvedLine } from "@/lib/cart";
import { MAX_QUANTITY, useCartStore } from "@/stores/cart-store";
import { ProductPrice } from "@/components/product/product-price";

export function CartLineItem({ line }: { line: ResolvedLine }) {
  const setQuantity = useCartStore((s) => s.setQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const outOfStock = line.stock <= 0;
  const maxQuantity = Math.max(1, Math.min(MAX_QUANTITY, line.stock));
  const name = line.product.name;

  return (
    <li className="flex gap-4 p-4 sm:gap-5 sm:p-5">
      <Link href={`/product/${line.product.slug}`} className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-white/50 sm:size-28" tabIndex={-1} aria-hidden>
        <ProductImage src={line.product.images[0]} alt="" fill sizes="112px" className="object-cover" />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="line-clamp-2 font-semibold text-ink-900">
              <Link href={`/product/${line.product.slug}`} className="hover:text-brand-700 hover:underline">
                {name}
              </Link>
            </h3>
            {line.optionLabel ? <p className="mt-0.5 text-xs text-ink-500">{line.optionLabel}</p> : null}
          </div>
          <button
            type="button"
            onClick={() => removeItem(line.lineId)}
            aria-label={`${name} কার্ট থেকে সরান`}
            className="rounded-lg p-2 text-ink-400 transition hover:bg-danger/10 hover:text-danger"
          >
            <Trash2 className="size-4" aria-hidden />
          </button>
        </div>

        <ProductPrice price={line.unitPrice} compareAtPrice={line.compareAtPrice} sale={line.sale} />

        {outOfStock ? (
          <p className="text-xs font-semibold text-danger" role="status">এই পণ্যটি এখন স্টকে নেই। সরিয়ে ফেলুন বা পরে কিনুন।</p>
        ) : line.quantity < line.requested ? (
          <p className="text-xs font-semibold text-promo-700" role="status">শুধু {formatCount(line.stock)}টি স্টকে আছে, পরিমাণ সেই অনুযায়ী সমন্বয় করা হয়েছে।</p>
        ) : "issue" in line && typeof line.issue === "string" ? (
          <p className="text-xs font-semibold text-promo-700" role="status">{line.issue}</p>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex items-center rounded-xl border border-ink-200 bg-white/70" role="group" aria-label={`${name} এর পরিমাণ`}>
            <button
              type="button"
              onClick={() => setQuantity(line.lineId, line.quantity - 1)}
              disabled={line.quantity <= 1 || outOfStock}
              aria-label="পরিমাণ কমান"
              className="flex size-9 items-center justify-center text-ink-700 transition hover:text-brand-700 disabled:opacity-40"
            >
              <Minus className="size-4" aria-hidden />
            </button>
            <output aria-live="polite" className="min-w-9 text-center text-sm font-semibold tabular-nums">
              {toBengaliDigits(line.quantity)}
            </output>
            <button
              type="button"
              onClick={() => setQuantity(line.lineId, line.quantity + 1)}
              disabled={line.quantity >= maxQuantity || outOfStock}
              aria-label="পরিমাণ বাড়ান"
              className="flex size-9 items-center justify-center text-ink-700 transition hover:text-brand-700 disabled:opacity-40"
            >
              <Plus className="size-4" aria-hidden />
            </button>
          </div>
          <p className="text-base font-bold text-ink-900">{formatPrice(line.lineTotal)}</p>
        </div>
      </div>
    </li>
  );
}
