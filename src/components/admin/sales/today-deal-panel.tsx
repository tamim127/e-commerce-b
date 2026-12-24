"use client";

import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { count, dateTime, fromDhakaLocalInput, taka } from "@/lib/admin/format";
import type { ProductPick } from "@/lib/admin/sales-types";
import { ApiError, useApiQuery } from "@/lib/admin/use-api";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { validateDeal, type AdminDealCampaign, type AdminTodayDealResponse } from "@/lib/admin/v2";
import { useCan } from "../admin-context";
import { ConfirmDialog } from "../confirm-dialog";
import { InlineError, SelectField, StatusBadge, TextField } from "../ui";
import { ProductPicker } from "./campaigns-panel";

const DEAL_PATH = "/admin/deals/today";

/**
 * "আজকের ডিল" (feature v2 #14): one product at a deal price until a chosen time (default: end of today, Dhaka).
 * The server checks the price against the list price, applies the deal in cart, quote and order, and ends
 * the previous deal when a new one is saved. This screen only edits it.
 */
export function TodayDealPanel() {
  const { data, error, loading, reload } = useApiQuery<AdminTodayDealResponse>(DEAL_PATH);
  const deal = data?.deal ?? null;

  if (error instanceof ApiError && error.status === 404) {
    return <p className="text-sm text-ink-600">আজকের ডিল ব্যবস্থাপনা এখন পাওয়া যাচ্ছে না। পরে আবার দেখুন।</p>;
  }
  if (error) {
    return (
      <p role="alert" className="text-sm text-rose-700">
        ডিলের তথ্য আনা যায়নি।{" "}
        <button type="button" onClick={reload} className="underline">
          আবার চেষ্টা করুন
        </button>
      </p>
    );
  }
  if (loading && data === undefined) return <p className="text-sm text-ink-500">লোড হচ্ছে…</p>;

  return (
    <div className="flex flex-col gap-6">
      <CurrentDeal deal={deal} onChanged={reload} />
      <DealForm onSaved={reload} hasDeal={Boolean(deal)} />
    </div>
  );
}

function dealState(deal: AdminDealCampaign): { label: string; tone: "neutral" | "success" | "warning" | "danger" | "info" } {
  const now = Date.now();
  if (!deal.isActive) return { label: "নিষ্ক্রিয়", tone: "neutral" };
  if (Date.parse(deal.startsAt) > now) return { label: "আসন্ন", tone: "info" };
  if (Date.parse(deal.endsAt) <= now) return { label: "শেষ", tone: "danger" };
  return { label: "চালু", tone: "success" };
}

function CurrentDeal({ deal, onChanged }: { deal: AdminDealCampaign | null; onChanged: () => void }) {
  const [removing, setRemoving] = useState(false);
  if (!deal) return <p className="text-sm text-ink-600">এখন কোনো ডিল চালু নেই।</p>;
  const state = dealState(deal);
  const line = deal.products[0];
  return (
    <section aria-labelledby="current-deal-heading" className="rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="current-deal-heading" className="font-semibold">
          বর্তমান ডিল
        </h3>
        <StatusBadge {...state} />
      </div>
      {line ? (
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div className="col-span-2">
            <dt className="text-xs text-ink-500">পণ্য</dt>
            <dd>
              <DealProductName productId={line.productId} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">ডিল মূল্য</dt>
            <dd className="font-semibold tabular-nums">{taka(line.salePrice)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">শেষ হবে</dt>
            <dd className="text-xs">{dateTime(deal.endsAt)}</dd>
          </div>
          <div className="col-span-2 sm:col-span-4">
            <dt className="text-xs text-ink-500">বিক্রি / সীমা</dt>
            <dd className="tabular-nums">{line.stockLimit !== null ? `${count(line.soldCount)} / ${count(line.stockLimit)}` : `${count(line.soldCount)} (সীমাহীন)`}</dd>
          </div>
        </dl>
      ) : null}
      <div className="mt-3">
        <Button variant="outline" size="sm" onClick={() => setRemoving(true)}>
          ডিল বন্ধ করুন
        </Button>
      </div>
      <ConfirmDialog
        open={removing}
        onOpenChange={(o) => !o && setRemoving(false)}
        title="ডিল বন্ধ করবেন?"
        description="এখনই সব চালু ও আসন্ন ডিল বন্ধ হবে। পণ্যগুলো স্বাভাবিক মূল্যে বিক্রি হবে।"
        confirmLabel="বন্ধ করুন"
        onConfirm={async () => {
          await apiFetch(DEAL_PATH, { method: "DELETE" });
          toast.success("ডিল বন্ধ হয়েছে।");
          setRemoving(false);
          onChanged();
        }}
      />
    </section>
  );
}

/** Shows the product name; falls back to nothing when the user cannot read products. */
function DealProductName({ productId }: { productId: string }) {
  const canRead = useCan("products:read");
  const { data } = useApiQuery<{ name: string }>(canRead ? `/admin/products/${productId}` : null);
  return <>{data?.name ?? (canRead ? "পণ্য লোড হচ্ছে…" : "নির্বাচিত পণ্য")}</>;
}

function DealForm({ hasDeal, onSaved }: { hasDeal: boolean; onSaved: () => void }) {
  const [product, setProduct] = useState<ProductPick | null>(null);
  const [variantId, setVariantId] = useState("");
  const [dealPrice, setDealPrice] = useState("");
  const [stockLimit, setStockLimit] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [local, setLocal] = useState<Record<string, string>>({});
  const m = useMutation();
  const errors = { ...m.fieldErrors, ...local };

  const variants = product?.variants ?? [];
  const chosen = variants.find((v) => v.id === variantId);
  // Same list price the server uses: the chosen variant's, else the cheapest active variant's, else the base price.
  const activePrices = variants.filter((v) => v.isActive !== false && v.price != null).map((v) => v.price as number);
  const listPrice = chosen?.price ?? (activePrices.length > 0 ? Math.min(...activePrices) : (product?.price ?? null));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const price = dealPrice.trim() === "" ? null : Number(dealPrice);
    const limitText = stockLimit.trim();
    const limit = limitText === "" ? null : Number(limitText);
    const endIso = fromDhakaLocalInput(endsAt);
    const errs = validateDeal({
      dealPrice: price !== null && Number.isFinite(price) ? price : null,
      listPrice,
      endsAt: endIso ? Date.parse(endIso) : null,
      stockLimit: limit !== null && Number.isFinite(limit) ? limit : null,
      now: Date.now(),
    });
    if (!product) errs.product = "একটি পণ্য বেছে নিন।";
    if (variants.length > 0 && !variantId) errs.variantId = "ভ্যারিয়েন্ট বেছে নিন।";
    if (endsAt && !endIso) errs.endsAt = "সঠিক সময় দিন।";
    setLocal(errs);
    if (Object.keys(errs).length || !product || price === null) return;

    const saved = await m.run(
      () =>
        apiFetch(DEAL_PATH, {
          method: "PUT",
          json: {
            productId: product.id,
            ...(variantId ? { variantId } : {}),
            dealPrice: price,
            ...(limit !== null ? { stockLimit: limit } : {}),
            ...(endIso ? { endsAt: endIso } : {}),
          },
        }),
      "ডিল সংরক্ষণ হয়েছে।",
    );
    if (saved !== undefined) {
      setProduct(null);
      setVariantId("");
      setDealPrice("");
      setStockLimit("");
      setEndsAt("");
      onSaved();
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4" aria-labelledby="deal-form-heading">
      <h3 id="deal-form-heading" className="font-semibold">
        {hasDeal ? "নতুন ডিল বসান" : "নতুন ডিল"}
      </h3>
      {hasDeal ? <p className="text-sm text-ink-600">নতুন ডিল সংরক্ষণ করলে বর্তমান ডিল বন্ধ হয়ে যাবে।</p> : null}
      <div>
        <p className="mb-1 text-sm font-medium">পণ্য</p>
        {product ? (
          <p className="text-sm">
            <span className="font-medium">{product.name}</span>
            {listPrice !== null ? <span className="text-ink-500"> · স্বাভাবিক মূল্য {taka(listPrice)}</span> : null}{" "}
            <button
              type="button"
              className="ml-2 text-xs text-brand-700 underline"
              onClick={() => {
                setProduct(null);
                setVariantId("");
              }}
            >
              বদলান
            </button>
          </p>
        ) : (
          <p className="text-sm text-ink-600">পণ্য খুঁজে বেছে নিন।</p>
        )}
        {product ? null : <ProductPicker exclude={[]} onPick={(p) => setProduct(p)} />}
        {errors.product ? <p className="mt-1 text-xs text-rose-700">{errors.product}</p> : null}
      </div>

      {variants.length > 0 ? (
        <SelectField
          label="ভ্যারিয়েন্ট"
          value={variantId}
          onChange={(e) => setVariantId(e.target.value)}
          error={errors.variantId}
          required
          options={[{ value: "", label: "বেছে নিন" }, ...variants.map((v) => ({ value: v.id, label: `${v.label ?? v.sku}${v.price != null ? ` (${taka(v.price)})` : ""}` }))]}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <TextField
          label={`ডিল মূল্য (৳)${listPrice !== null ? ` · স্বাভাবিক ${taka(listPrice)}` : ""}`}
          inputMode="decimal"
          value={dealPrice}
          onChange={(e) => setDealPrice(e.target.value)}
          error={errors.dealPrice}
          required
        />
        <TextField label="সর্বোচ্চ বিক্রি (ঐচ্ছিক)" inputMode="numeric" value={stockLimit} onChange={(e) => setStockLimit(e.target.value)} error={errors.stockLimit} hint="ফাঁকা = সীমাহীন" />
        <TextField
          label="শেষ (বাংলাদেশ সময়, ঐচ্ছিক)"
          type="datetime-local"
          value={endsAt}
          onChange={(e) => setEndsAt(e.target.value)}
          error={errors.endsAt}
          hint="ফাঁকা = আজ রাত ১২টা পর্যন্ত"
        />
      </div>
      <InlineError message={m.error} />
      <div>
        <Button type="submit" disabled={m.pending} aria-busy={m.pending}>
          {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          ডিল সংরক্ষণ করুন
        </Button>
      </div>
    </form>
  );
}
