"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Archive, ArrowLeft, Eye, EyeOff, Loader2, RotateCcw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { count, dateTime, PRODUCT_STATUS, statusOf } from "@/lib/admin/format";
import { useApiQuery } from "@/lib/admin/use-api";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { useCan } from "../admin-context";
import { ConfirmDialog } from "../confirm-dialog";
import { RequirePermission } from "../require-permission";
import { Card, CheckboxField, ErrorState, InlineError, LoadingState, PageHeader, SelectField, StatusBadge, TextAreaField, TextField } from "../ui";
import { GalleryEditor, type GalleryImage } from "./gallery-editor";
import { categoryOptions, slugify, SLUG_RE, type AdminBrand, type AdminCategory, type AdminProduct } from "./types";
import { splitValues, VariantsEditor, type OptionDraft, type VariantDraft } from "./variants-editor";

interface Draft {
  name: string;
  nameEn: string;
  slug: string;
  description: string;
  categoryId: string;
  brandId: string;
  sku: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  lowStockThreshold: string;
  deliveryDays: string;
  weightGrams: string;
  tags: string;
  isFeatured: boolean;
  seoTitle: string;
  seoDescription: string;
  images: GalleryImage[];
  options: OptionDraft[];
  variants: VariantDraft[];
}

const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

function toDraft(p: AdminProduct | null): Draft {
  return {
    name: p?.name ?? "",
    nameEn: p?.nameEn ?? "",
    slug: p?.slug ?? "",
    description: p?.description ?? "",
    categoryId: p?.categoryId ?? "",
    brandId: p?.brandId ?? "",
    sku: p?.sku ?? "",
    price: str(p?.price),
    compareAtPrice: str(p?.compareAtPrice),
    stock: p ? String(p.productStock) : "0",
    lowStockThreshold: p ? String(p.lowStockThreshold) : "",
    deliveryDays: p ? String(p.deliveryDays) : "",
    weightGrams: str(p?.weightGrams),
    tags: (p?.tags ?? []).join(", "),
    isFeatured: p?.isFeatured ?? false,
    seoTitle: p?.seoTitle ?? "",
    seoDescription: p?.seoDescription ?? "",
    images: (p?.images ?? []).map((i) => ({ url: i.url, alt: i.alt ?? "", mediaAssetId: i.mediaAssetId })),
    options: (p?.variantOptions ?? []).map((o) => ({ key: o.key, label: o.label, values: o.values.join(", ") })),
    variants: (p?.variants ?? []).map((v) => ({
      id: v.id,
      sku: v.sku,
      options: v.options,
      price: str(v.price),
      compareAtPrice: str(v.compareAtPrice),
      stock: "",
      currentStock: v.stock,
      isActive: v.isActive,
    })),
  };
}

const MONEY_RE = /^\d+(\.\d{1,2})?$/;
const INT_RE = /^\d+$/;

/** Client-side checks mirror the API's DTO rules; the API validates again and its field errors are shown too. */
function validate(d: Draft, creating: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.name.trim()) e.name = "পণ্যের নাম দিন।";
  if (!SLUG_RE.test(d.slug)) e.slug = "স্লাগে শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন চলবে।";
  if (!d.categoryId) e.categoryId = "ক্যাটাগরি বেছে নিন।";
  const hasVariants = d.options.some((o) => o.key.trim());
  if (!hasVariants && !MONEY_RE.test(d.price.trim())) e.price = "সঠিক দাম দিন (সর্বোচ্চ ২ দশমিক)।";
  if (d.compareAtPrice.trim() && !MONEY_RE.test(d.compareAtPrice.trim())) e.compareAtPrice = "সঠিক দাম দিন।";
  if (creating && !hasVariants && !INT_RE.test(d.stock.trim())) e.stock = "০ বা তার বেশি পূর্ণসংখ্যা দিন।";
  if (d.lowStockThreshold.trim() && !INT_RE.test(d.lowStockThreshold.trim())) e.lowStockThreshold = "পূর্ণসংখ্যা দিন।";
  if (d.deliveryDays.trim() && (!INT_RE.test(d.deliveryDays.trim()) || Number(d.deliveryDays) > 90)) e.deliveryDays = "০–৯০ এর মধ্যে দিন।";
  if (d.weightGrams.trim() && !INT_RE.test(d.weightGrams.trim())) e.weightGrams = "গ্রামে পূর্ণসংখ্যা দিন।";
  d.options.forEach((o, i) => {
    if (o.key.trim() && !/^[\p{L}\p{N}_-]{1,50}$/u.test(o.key.trim())) e[`variantOptions.${i}.key`] = "কী-তে শুধু অক্ষর, সংখ্যা, _ ও - চলবে।";
    if (o.key.trim() && splitValues(o.values).length === 0) e[`variantOptions.${i}.values`] = "অন্তত একটি মান দিন।";
  });
  if (hasVariants) {
    d.variants.forEach((v, i) => {
      if (!v.sku.trim()) e[`variants.${i}.sku`] = "SKU দিন।";
      if (!MONEY_RE.test(v.price.trim())) e[`variants.${i}.price`] = "সঠিক দাম দিন।";
      if (v.compareAtPrice.trim() && !MONEY_RE.test(v.compareAtPrice.trim())) e[`variants.${i}.compareAtPrice`] = "সঠিক দাম দিন।";
      if (!v.id && !INT_RE.test(v.stock.trim() || "0")) e[`variants.${i}.stock`] = "স্টক পূর্ণসংখ্যা দিন।";
    });
  }
  return e;
}

function toPayload(d: Draft, creating: boolean) {
  const options = d.options
    .filter((o) => o.key.trim())
    .map((o) => ({ key: o.key.trim(), label: o.label.trim() || o.key.trim(), values: splitValues(o.values) }));
  const hasVariants = options.length > 0;
  const variants = hasVariants
    ? d.variants.map((v) => ({
        ...(v.id ? { id: v.id } : {}),
        sku: v.sku.trim(),
        options: Object.fromEntries(options.map((o) => [o.key, v.options[o.key] ?? ""]).filter(([, val]) => val)),
        price: Number(v.price),
        compareAtPrice: v.compareAtPrice.trim() ? Number(v.compareAtPrice) : null,
        ...(v.id ? {} : { stock: Number(v.stock || 0) }),
        isActive: v.isActive,
      }))
    : [];
  const activePrices = variants.filter((v) => v.isActive && Number.isFinite(v.price)).map((v) => v.price);
  return {
    slug: d.slug.trim(),
    name: d.name.trim(),
    nameEn: d.nameEn.trim() || undefined,
    description: d.description,
    categoryId: d.categoryId,
    brandId: d.brandId || null,
    sku: hasVariants ? null : d.sku.trim() || null,
    // With variants the API recalculates the product price as the lowest active variant price.
    price: hasVariants ? (activePrices.length ? Math.min(...activePrices) : 0) : Number(d.price),
    compareAtPrice: hasVariants ? null : d.compareAtPrice.trim() ? Number(d.compareAtPrice) : null,
    ...(creating && !hasVariants ? { stock: Number(d.stock || 0) } : {}),
    ...(d.lowStockThreshold.trim() ? { lowStockThreshold: Number(d.lowStockThreshold) } : {}),
    ...(d.deliveryDays.trim() ? { deliveryDays: Number(d.deliveryDays) } : {}),
    ...(d.weightGrams.trim() ? { weightGrams: Number(d.weightGrams) } : {}),
    isFeatured: d.isFeatured,
    tags: d.tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 30),
    seoTitle: d.seoTitle.trim() || undefined,
    seoDescription: d.seoDescription.trim() || undefined,
    variantOptions: options,
    variants,
    images: d.images.map((i) => ({ url: i.url, ...(i.alt.trim() ? { alt: i.alt.trim() } : {}), ...(i.mediaAssetId ? { mediaAssetId: i.mediaAssetId } : {}) })),
  };
}

type Action = "publish" | "unpublish" | "archive" | "delete" | "restore";

function ProductEditor({ product, onSaved }: { product: AdminProduct | null; onSaved: (p: AdminProduct) => void }) {
  const creating = product === null;
  const router = useRouter();
  const canWrite = useCan("products:write");
  const canPublish = useCan("products:publish");
  const [draft, setDraft] = useState<Draft>(() => toDraft(product));
  const [slugTouched, setSlugTouched] = useState(!creating);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<Action | null>(null);
  const save = useMutation();
  const action = useMutation();

  const categories = useApiQuery<{ items: AdminCategory[] }>("/admin/categories");
  const brands = useApiQuery<{ items: AdminBrand[] }>("/admin/brands");

  const errors = { ...save.fieldErrors, ...action.fieldErrors, ...localErrors };
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const readOnly = !canWrite || Boolean(product?.deletedAt);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v = validate(draft, creating);
    setLocalErrors(v);
    save.reset();
    if (Object.keys(v).length) {
      document.getElementById("product-form-errors")?.focus();
      return;
    }
    const payload: Partial<ReturnType<typeof toPayload>> = toPayload(draft, creating);
    // PATCH keeps the gallery when `images` is omitted. Send it only when it changed, so an untouched gallery with
    // legacy paths (e.g. seeded /images/...) does not fail the /media or https rule.
    if (!creating && JSON.stringify(payload.images) === JSON.stringify(toPayload(toDraft(product), false).images)) delete payload.images;
    const result = await save.run(
      () =>
        creating
          ? apiFetch<AdminProduct>("/admin/products", { method: "POST", json: payload })
          : apiFetch<AdminProduct>(`/admin/products/${product.id}`, { method: "PATCH", json: payload }),
      creating ? "পণ্যটি খসড়া হিসেবে তৈরি হয়েছে" : "পরিবর্তন সংরক্ষিত হয়েছে",
    );
    if (!result) {
      document.getElementById("product-form-errors")?.focus();
      return;
    }
    if (creating) router.replace(`/admin/products/${result.id}`);
    else onSaved(result);
  }

  async function runAction(a: Action) {
    if (!product) return;
    if (a === "delete") {
      await apiFetch(`/admin/products/${product.id}`, { method: "DELETE" });
      toast.success("পণ্যটি মুছে ফেলা হয়েছে (পুনরুদ্ধার করা যাবে)");
      router.replace("/admin/products");
      return;
    }
    const path = a === "publish" ? "publish" : a === "unpublish" ? "unpublish" : a === "archive" ? "archive" : "restore";
    const updated = await apiFetch<AdminProduct>(`/admin/products/${product.id}/${path}`, { method: "POST" });
    const msg = { publish: "পণ্যটি প্রকাশিত হয়েছে", unpublish: "পণ্যটি খসড়ায় ফেরত নেওয়া হয়েছে", archive: "পণ্যটি আর্কাইভ হয়েছে", restore: "পণ্যটি পুনরুদ্ধার হয়েছে (খসড়া)" }[a];
    toast.success(msg);
    onSaved(updated);
  }

  async function quickAction(a: "publish" | "unpublish" | "restore") {
    await action.run(() => runAction(a));
  }

  const status = product ? statusOf(PRODUCT_STATUS, product.status) : null;
  const errorCount = Object.keys(errors).length;
  const catOptions = [{ value: "", label: "— বেছে নিন —" }, ...categoryOptions(categories.data?.items ?? [])];
  const brandOptions = [{ value: "", label: "— কোনো ব্র্যান্ড নয় —" }, ...(brands.data?.items ?? []).map((b) => ({ value: b.id, label: b.isActive ? b.name : `${b.name} (নিষ্ক্রিয়)` }))];

  return (
    <>
      <PageHeader
        title={creating ? "নতুন পণ্য" : product.name}
        description={
          product ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              {status ? <StatusBadge {...status} /> : null}
              {product.deletedAt ? <StatusBadge tone="danger" label="মুছে ফেলা" /> : null}
              <span>শেষ হালনাগাদ {dateTime(product.updatedAt)}</span>
              <span>· বিক্রি {count(product.soldCount)}</span>
            </span>
          ) : (
            "নতুন পণ্য খসড়া হিসেবে তৈরি হয়; প্রকাশ করতে আলাদা অনুমতি লাগে।"
          )
        }
        actions={
          <>
            <Button variant="outline" render={<Link href="/admin/products" />}>
              <ArrowLeft aria-hidden /> তালিকা
            </Button>
            {product && !product.deletedAt && canPublish ? (
              <>
                {product.status !== "ACTIVE" ? (
                  <Button variant="outline" onClick={() => quickAction("publish")} disabled={action.pending}>
                    <Eye aria-hidden /> প্রকাশ করুন
                  </Button>
                ) : (
                  <Button variant="outline" onClick={() => quickAction("unpublish")} disabled={action.pending}>
                    <EyeOff aria-hidden /> অপ্রকাশিত করুন
                  </Button>
                )}
                {product.status !== "ARCHIVED" ? (
                  <Button variant="outline" onClick={() => setConfirm("archive")}>
                    <Archive aria-hidden /> আর্কাইভ
                  </Button>
                ) : null}
              </>
            ) : null}
            {product && product.deletedAt && canWrite ? (
              <Button variant="outline" onClick={() => quickAction("restore")} disabled={action.pending}>
                <RotateCcw aria-hidden /> পুনরুদ্ধার
              </Button>
            ) : null}
            {product && !product.deletedAt && canWrite ? (
              <Button variant="destructive" onClick={() => setConfirm("delete")}>
                <Trash2 aria-hidden /> মুছুন
              </Button>
            ) : null}
          </>
        }
      />

      <form onSubmit={submit} noValidate className="flex flex-col gap-5" aria-describedby="product-form-errors">
        <div id="product-form-errors" tabIndex={-1} className="outline-none">
          <InlineError message={action.error ?? save.error ?? (errorCount && Object.keys(localErrors).length ? "কিছু ঘর সঠিকভাবে পূরণ করা হয়নি। চিহ্নিত ঘরগুলো দেখুন।" : null)} />
        </div>
        <fieldset disabled={readOnly} className="flex min-w-0 flex-col gap-5">
          <Card title="মূল তথ্য">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <TextField label="নাম (বাংলা)" required value={draft.name} maxLength={200} onChange={(e) => set("name", e.target.value)} error={errors.name} />
              <TextField
                label="নাম (ইংরেজি)"
                value={draft.nameEn}
                maxLength={200}
                onChange={(e) => {
                  set("nameEn", e.target.value);
                  if (!slugTouched) set("slug", slugify(e.target.value));
                }}
                error={errors.nameEn}
                hint="স্লাগ এখান থেকে তৈরি হয়"
              />
              <TextField
                label="স্লাগ (URL)"
                required
                value={draft.slug}
                maxLength={160}
                onChange={(e) => {
                  setSlugTouched(true);
                  set("slug", e.target.value.toLowerCase());
                }}
                error={errors.slug}
                hint={draft.slug ? `/product/${draft.slug}` : "যেমন: cotton-saree"}
              />
              <SelectField label="ক্যাটাগরি" required value={draft.categoryId} onChange={(e) => set("categoryId", e.target.value)} options={catOptions} error={errors.categoryId} />
              <SelectField label="ব্র্যান্ড" value={draft.brandId} onChange={(e) => set("brandId", e.target.value)} options={brandOptions} error={errors.brandId} />
              <TextField label="ট্যাগ" value={draft.tags} onChange={(e) => set("tags", e.target.value)} hint="কমা দিয়ে আলাদা করুন" error={errors.tags} />
              <TextAreaField label="বিবরণ" className="md:col-span-2" rows={6} value={draft.description} maxLength={20000} onChange={(e) => set("description", e.target.value)} error={errors.description} />
              <CheckboxField label="বিশেষ (ফিচার্ড) পণ্য" hint="হোম পেজের বিশেষ তালিকায় দেখাতে" checked={draft.isFeatured} onChange={(e) => set("isFeatured", e.target.checked)} />
            </div>
          </Card>

          <Card title="ছবি">
            <GalleryEditor images={draft.images} onChange={(images) => set("images", images)} error={errors.images} defaultAlt={draft.name} />
          </Card>

          <Card title="দাম ও স্টক">
            {draft.options.some((o) => o.key.trim()) ? (
              <p className="mb-3 text-sm text-ink-600">এই পণ্যের ভ্যারিয়েন্ট আছে: দাম ও স্টক প্রতিটি ভ্যারিয়েন্টে আলাদা (নিচে দেখুন)। পণ্যের দাম হবে সবচেয়ে কম দামের সক্রিয় ভ্যারিয়েন্টের দাম।</p>
            ) : null}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {!draft.options.some((o) => o.key.trim()) ? (
                <>
                  <TextField label="দাম (৳)" required inputMode="decimal" value={draft.price} onChange={(e) => set("price", e.target.value)} error={errors.price} />
                  <TextField label="আগের দাম (৳)" inputMode="decimal" value={draft.compareAtPrice} onChange={(e) => set("compareAtPrice", e.target.value)} error={errors.compareAtPrice} hint="ছাড় দেখাতে; বর্তমান দামের চেয়ে বেশি হতে হবে" />
                  <TextField label="SKU" value={draft.sku} maxLength={64} onChange={(e) => set("sku", e.target.value)} error={errors.sku} />
                  {creating ? (
                    <TextField label="প্রারম্ভিক স্টক" inputMode="numeric" value={draft.stock} onChange={(e) => set("stock", e.target.value)} error={errors.stock} />
                  ) : (
                    <div className="flex flex-col gap-1.5 text-sm">
                      <span className="font-medium text-ink-800">বর্তমান স্টক</span>
                      <span className="tabular-nums">{count(product.productStock)}</span>
                      <Link href={`/admin/inventory?productId=${product.id}`} className="text-xs text-brand-700 hover:underline">
                        ইনভেন্টরি থেকে স্টক বদলান
                      </Link>
                    </div>
                  )}
                </>
              ) : null}
              <TextField label="কম স্টকের সীমা" inputMode="numeric" value={draft.lowStockThreshold} onChange={(e) => set("lowStockThreshold", e.target.value)} error={errors.lowStockThreshold} hint="এর সমান বা কম হলে সতর্কতা দেখাবে" />
              <TextField label="ডেলিভারি (দিন)" inputMode="numeric" value={draft.deliveryDays} onChange={(e) => set("deliveryDays", e.target.value)} error={errors.deliveryDays} />
              <TextField label="ওজন (গ্রাম)" inputMode="numeric" value={draft.weightGrams} onChange={(e) => set("weightGrams", e.target.value)} error={errors.weightGrams} />
            </div>
          </Card>

          <Card title="ভ্যারিয়েন্ট">
            <VariantsEditor
              options={draft.options}
              variants={draft.variants}
              onOptions={(o) => set("options", o)}
              onVariants={(v) => set("variants", v)}
              fieldErrors={errors}
              baseSku={draft.sku || draft.slug.toUpperCase().slice(0, 20)}
              basePrice={draft.price}
            />
          </Card>

          <Card title="SEO">
            <div className="grid grid-cols-1 gap-4">
              <TextField label="SEO শিরোনাম" value={draft.seoTitle} maxLength={160} onChange={(e) => set("seoTitle", e.target.value)} error={errors.seoTitle} hint="খালি রাখলে পণ্যের নাম ব্যবহৃত হবে" />
              <TextAreaField label="SEO বিবরণ" value={draft.seoDescription} maxLength={320} rows={3} onChange={(e) => set("seoDescription", e.target.value)} error={errors.seoDescription} />
            </div>
          </Card>
        </fieldset>

        {!readOnly ? (
          <div className="sticky bottom-0 z-10 -mx-3 flex justify-end gap-2 border-t border-border bg-white/95 px-3 py-3 backdrop-blur sm:-mx-5 sm:px-5">
            <Button type="submit" size="lg" disabled={save.pending} aria-busy={save.pending}>
              {save.pending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
              {creating ? "খসড়া তৈরি করুন" : "সংরক্ষণ করুন"}
            </Button>
          </div>
        ) : null}
      </form>

      <ConfirmDialog
        open={confirm === "archive"}
        onOpenChange={(o) => setConfirm(o ? "archive" : null)}
        title="পণ্যটি আর্কাইভ করবেন?"
        description="আর্কাইভ করা পণ্য স্টোরে দেখাবে না এবং কেনা যাবে না। পরে আবার খসড়া বা প্রকাশিত করা যাবে।"
        confirmLabel="আর্কাইভ করুন"
        onConfirm={() => runAction("archive")}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => setConfirm(o ? "delete" : null)}
        title="পণ্যটি মুছে ফেলবেন?"
        description="পণ্যটি স্টোর ও তালিকা থেকে সরে যাবে। অর্ডারের ইতিহাস অপরিবর্তিত থাকবে, এবং “মুছে ফেলা পণ্য” থেকে পুনরুদ্ধার করা যাবে।"
        confirmLabel="মুছে ফেলুন"
        onConfirm={() => runAction("delete")}
      />
    </>
  );
}

function EditProduct({ id }: { id: string }) {
  const q = useApiQuery<AdminProduct>(`/admin/products/${id}`);
  const [saved, setSaved] = useState<AdminProduct | null>(null);
  const product = saved && saved.id === id && (!q.data || saved.updatedAt >= q.data.updatedAt) ? saved : q.data;
  if (q.error && !product) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!product) return <LoadingState />;
  // Re-mount the editor whenever the server copy changes so the form shows exactly what was saved.
  return <ProductEditor key={`${product.id}-${product.updatedAt}-${product.status}-${product.deletedAt ?? ""}`} product={product} onSaved={setSaved} />;
}

export function ProductFormScreen({ mode }: { mode: "create" | "edit" }) {
  const params = useParams<{ id?: string }>();
  return (
    <RequirePermission anyOf={mode === "create" ? ["products:write"] : ["products:read"]}>
      {mode === "create" ? <ProductEditor product={null} onSaved={() => undefined} /> : params.id ? <EditProduct id={params.id} /> : <LoadingState />}
    </RequirePermission>
  );
}
