"use client";

import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { fromDhakaLocalInput } from "@/lib/admin/format";
import type { ProductPick } from "@/lib/admin/sales-types";
import { ApiError, useApiQuery } from "@/lib/admin/use-api";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { validateDeal, type AdminDealCampaign, type AdminTodayDealResponse } from "@/lib/admin/v2";
import { useAdminI18n } from "../admin-i18n";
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
  const { pick } = useAdminI18n();

  if (error instanceof ApiError && error.status === 404) {
    return (
      <p className="text-sm text-ink-600">
        {pick("আজকের ডিল ব্যবস্থাপনা এখন পাওয়া যাচ্ছে না। পরে আবার দেখুন।", "Today's deal management is unavailable right now. Check back later.")}
      </p>
    );
  }
  if (error) {
    return (
      <p role="alert" className="text-sm text-rose-700">
        {pick("ডিলের তথ্য আনা যায়নি।", "Could not load the deal.")}{" "}
        <button type="button" onClick={reload} className="underline">
          {pick("আবার চেষ্টা করুন", "Try again")}
        </button>
      </p>
    );
  }
  if (loading && data === undefined) return <p className="text-sm text-ink-500">{pick("লোড হচ্ছে…", "Loading…")}</p>;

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

const DEAL_STATE_EN: Record<string, string> = { নিষ্ক্রিয়: "Inactive", আসন্ন: "Upcoming", শেষ: "Ended", চালু: "Live" };

function CurrentDeal({ deal, onChanged }: { deal: AdminDealCampaign | null; onChanged: () => void }) {
  const [removing, setRemoving] = useState(false);
  const { pick, count, taka, dateTime, locale } = useAdminI18n();
  if (!deal) return <p className="text-sm text-ink-600">{pick("এখন কোনো ডিল চালু নেই।", "No deal is running right now.")}</p>;
  const state = dealState(deal);
  const stateLabel = locale === "en" ? (DEAL_STATE_EN[state.label] ?? state.label) : state.label;
  const line = deal.products[0];
  return (
    <section aria-labelledby="current-deal-heading" className="rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="current-deal-heading" className="font-semibold">
          {pick("বর্তমান ডিল", "Current deal")}
        </h3>
        <StatusBadge label={stateLabel} tone={state.tone} />
      </div>
      {line ? (
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div className="col-span-2">
            <dt className="text-xs text-ink-500">{pick("পণ্য", "Product")}</dt>
            <dd>
              <DealProductName productId={line.productId} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">{pick("ডিল মূল্য", "Deal price")}</dt>
            <dd className="font-semibold tabular-nums">{taka(line.salePrice)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">{pick("শেষ হবে", "Ends")}</dt>
            <dd className="text-xs">{dateTime(deal.endsAt)}</dd>
          </div>
          <div className="col-span-2 sm:col-span-4">
            <dt className="text-xs text-ink-500">{pick("বিক্রি / সীমা", "Sold / limit")}</dt>
            <dd className="tabular-nums">
              {line.stockLimit !== null
                ? `${count(line.soldCount)} / ${count(line.stockLimit)}`
                : pick(`${count(line.soldCount)} (সীমাহীন)`, `${count(line.soldCount)} (unlimited)`)}
            </dd>
          </div>
        </dl>
      ) : null}
      <div className="mt-3">
        <Button variant="outline" size="sm" onClick={() => setRemoving(true)}>
          {pick("ডিল বন্ধ করুন", "End deal")}
        </Button>
      </div>
      <ConfirmDialog
        open={removing}
        onOpenChange={(o) => !o && setRemoving(false)}
        title={pick("ডিল বন্ধ করবেন?", "End the deal?")}
        description={pick(
          "এখনই সব চালু ও আসন্ন ডিল বন্ধ হবে। পণ্যগুলো স্বাভাবিক মূল্যে বিক্রি হবে।",
          "All live and upcoming deals will end now. Products go back to their normal price.",
        )}
        confirmLabel={pick("বন্ধ করুন", "End")}
        onConfirm={async () => {
          await apiFetch(DEAL_PATH, { method: "DELETE" });
          toast.success(pick("ডিল বন্ধ হয়েছে।", "Deal ended."));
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
  const { pick } = useAdminI18n();
  return <>{data?.name ?? (canRead ? pick("পণ্য লোড হচ্ছে…", "Loading product…") : pick("নির্বাচিত পণ্য", "Selected product"))}</>;
}

function DealForm({ hasDeal, onSaved }: { hasDeal: boolean; onSaved: () => void }) {
  const [product, setProduct] = useState<ProductPick | null>(null);
  const [variantId, setVariantId] = useState("");
  const [dealPrice, setDealPrice] = useState("");
  const [stockLimit, setStockLimit] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [local, setLocal] = useState<Record<string, string>>({});
  const m = useMutation();
  const { pick, tx, taka } = useAdminI18n();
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
    const errs: Record<string, string> = validateDeal({
      dealPrice: price !== null && Number.isFinite(price) ? price : null,
      listPrice,
      endsAt: endIso ? Date.parse(endIso) : null,
      stockLimit: limit !== null && Number.isFinite(limit) ? limit : null,
      now: Date.now(),
    });
    if (!product) errs.product = pick("একটি পণ্য বেছে নিন।", "Choose a product.");
    if (variants.length > 0 && !variantId) errs.variantId = pick("ভ্যারিয়েন্ট বেছে নিন।", "Choose a variant.");
    if (endsAt && !endIso) errs.endsAt = pick("সঠিক সময় দিন।", "Enter a valid time.");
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
      pick("ডিল সংরক্ষণ হয়েছে।", "Deal saved."),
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
        {hasDeal ? pick("নতুন ডিল বসান", "Set a new deal") : pick("নতুন ডিল", "New deal")}
      </h3>
      {hasDeal ? (
        <p className="text-sm text-ink-600">{pick("নতুন ডিল সংরক্ষণ করলে বর্তমান ডিল বন্ধ হয়ে যাবে।", "Saving a new deal ends the current one.")}</p>
      ) : null}
      <div>
        <p className="mb-1 text-sm font-medium">{pick("পণ্য", "Product")}</p>
        {product ? (
          <p className="text-sm">
            <span className="font-medium">{product.name}</span>
            {listPrice !== null ? (
              <span className="text-ink-500">
                {" "}
                · {pick("স্বাভাবিক মূল্য", "normal price")} {taka(listPrice)}
              </span>
            ) : null}{" "}
            <button
              type="button"
              className="ml-2 text-xs text-brand-700 underline"
              onClick={() => {
                setProduct(null);
                setVariantId("");
              }}
            >
              {pick("বদলান", "Change")}
            </button>
          </p>
        ) : (
          <p className="text-sm text-ink-600">{pick("পণ্য খুঁজে বেছে নিন।", "Search for a product and choose it.")}</p>
        )}
        {product ? null : <ProductPicker exclude={[]} onPick={(p) => setProduct(p)} />}
        {errors.product ? <p className="mt-1 text-xs text-rose-700">{errors.product}</p> : null}
      </div>

      {variants.length > 0 ? (
        <SelectField
          label={pick("ভ্যারিয়েন্ট", "Variant")}
          value={variantId}
          onChange={(e) => setVariantId(e.target.value)}
          error={errors.variantId}
          required
          options={[
            { value: "", label: pick("বেছে নিন", "Choose") },
            ...variants.map((v) => ({ value: v.id, label: `${v.label ?? v.sku}${v.price != null ? ` (${taka(v.price)})` : ""}` })),
          ]}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <TextField
          label={
            listPrice !== null
              ? pick(`ডিল মূল্য (৳) · স্বাভাবিক ${taka(listPrice)}`, `Deal price (৳) · normal ${taka(listPrice)}`)
              : pick("ডিল মূল্য (৳)", "Deal price (৳)")
          }
          inputMode="decimal"
          value={dealPrice}
          onChange={(e) => setDealPrice(e.target.value)}
          error={tx(errors.dealPrice)}
          required
        />
        <TextField
          label={pick("সর্বোচ্চ বিক্রি (ঐচ্ছিক)", "Maximum sales (optional)")}
          inputMode="numeric"
          value={stockLimit}
          onChange={(e) => setStockLimit(e.target.value)}
          error={tx(errors.stockLimit)}
          hint={pick("ফাঁকা = সীমাহীন", "Empty = unlimited")}
        />
        <TextField
          label={pick("শেষ (বাংলাদেশ সময়, ঐচ্ছিক)", "End (Bangladesh time, optional)")}
          type="datetime-local"
          value={endsAt}
          onChange={(e) => setEndsAt(e.target.value)}
          error={tx(errors.endsAt)}
          hint={pick("ফাঁকা = আজ রাত ১২টা পর্যন্ত", "Empty = until midnight tonight")}
        />
      </div>
      <InlineError message={m.error} />
      <div>
        <Button type="submit" disabled={m.pending} aria-busy={m.pending}>
          {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {pick("ডিল সংরক্ষণ করুন", "Save deal")}
        </Button>
      </div>
    </form>
  );
}
