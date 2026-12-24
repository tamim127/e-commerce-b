"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api/client";
import { count, dateTime, fromDhakaLocalInput, taka, toDhakaLocalInput } from "@/lib/admin/format";
import type { AdminCampaign, CampaignType, ProductPick } from "@/lib/admin/sales-types";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import { useDebounced } from "@/lib/admin/use-debounced";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { useCan } from "../admin-context";
import { ConfirmDialog } from "../confirm-dialog";
import { ImageUploadField } from "../image-upload";
import { CheckboxField, FilterSelect, InlineError, LoadingState, Pagination, QueryBoundary, SearchBox, StatusBadge, Table, Td, TextField, Th, Toolbar } from "../ui";

const LINK_RE = /^(\/[A-Za-z0-9\-._~/?=&%]*|https:\/\/[^\s"'<>]+)$/;

function campaignState(c: AdminCampaign): { label: string; tone: "neutral" | "success" | "warning" | "danger" | "info" } {
  const now = Date.now();
  if (!c.isActive) return { label: "নিষ্ক্রিয়", tone: "neutral" };
  if (Date.parse(c.startsAt) > now) return { label: "আসন্ন", tone: "info" };
  if (Date.parse(c.endsAt) <= now) return { label: "শেষ", tone: "neutral" };
  return { label: "চলমান", tone: "success" };
}

export function CampaignsPanel({ type }: { type: CampaignType }) {
  const [state, setState] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminCampaign | null>(null);
  const { data, error, loading, reload } = useApiQuery<Page<AdminCampaign>>("/admin/campaigns", { type, state, page, pageSize: 20 });
  const noun = type === "FLASH_SALE" ? "ফ্ল্যাশ সেল" : "ব্যানার";

  return (
    <>
      <Toolbar>
        <FilterSelect
          label="সময়"
          value={state}
          onChange={(v) => {
            setState(v);
            setPage(1);
          }}
          options={[
            { value: "", label: "সব" },
            { value: "running", label: "চলমান" },
            { value: "upcoming", label: "আসন্ন" },
            { value: "ended", label: "শেষ" },
          ]}
        />
        <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
          <Plus aria-hidden /> নতুন {noun}
        </Button>
      </Toolbar>
      <QueryBoundary loading={loading} error={error} empty={data ? data.items.length === 0 : undefined} onRetry={reload} emptyTitle={`কোনো ${noun} নেই`}>
        {data ? (
          <>
            <Table label={`${noun} তালিকা`}>
              <thead>
                <tr>
                  <Th>নাম</Th>
                  <Th>সময়</Th>
                  {type === "FLASH_SALE" ? <Th className="text-right">পণ্য</Th> : <Th>লিংক</Th>}
                  <Th>অবস্থা</Th>
                  <Th>
                    <span className="sr-only">কাজ</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id}>
                    <Td>
                      <p className="font-medium">{c.name}</p>
                      {c.title ? <p className="text-xs text-ink-500">{c.title}</p> : null}
                    </Td>
                    <Td className="text-xs whitespace-nowrap">
                      {dateTime(c.startsAt)} – {dateTime(c.endsAt)}
                    </Td>
                    {type === "FLASH_SALE" ? <Td className="text-right tabular-nums">{count(c.productCount ?? 0)}</Td> : <Td className="text-xs">{c.linkUrl ?? "—"}</Td>}
                    <Td>
                      <StatusBadge {...campaignState(c)} />
                    </Td>
                    <Td className="text-right whitespace-nowrap">
                      <Button variant="ghost" size="icon-sm" onClick={() => setEditing(c.id)} aria-label={`${c.name} সম্পাদনা`}>
                        <Pencil aria-hidden />
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => setDeleting(c)} aria-label={`${c.name} মুছুন`}>
                        <Trash2 className="text-rose-700" aria-hidden />
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : null}
      </QueryBoundary>

      {editing === "new" ? (
        <CampaignForm
          type={type}
          campaign={null}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      ) : editing ? (
        <CampaignEditLoader
          id={editing}
          type={type}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`${noun} মুছবেন?`}
        description={deleting ? `"${deleting.name}" মুছে ফেলা হবে। এটি ফিরিয়ে আনা যাবে না।` : undefined}
        confirmLabel="মুছুন"
        onConfirm={async () => {
          if (!deleting) return;
          await apiFetch(`/admin/campaigns/${deleting.id}`, { method: "DELETE" });
          toast.success(`${noun} মুছে ফেলা হয়েছে।`);
          setDeleting(null);
          reload();
        }}
      />
    </>
  );
}

function CampaignEditLoader({ id, type, onClose, onSaved }: { id: string; type: CampaignType; onClose: () => void; onSaved: () => void }) {
  const { data, error, reload } = useApiQuery<AdminCampaign>(`/admin/campaigns/${id}`);
  if (data && data.id === id) return <CampaignForm type={type} campaign={data} onClose={onClose} onSaved={onSaved} />;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>লোড হচ্ছে</DialogTitle>
        </DialogHeader>
        {error ? (
          <>
            <InlineError message={error.message} />
            <Button variant="outline" onClick={reload}>
              আবার চেষ্টা করুন
            </Button>
          </>
        ) : (
          <LoadingState />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface ProductRow {
  key: string;
  productId: string;
  variantId: string;
  salePrice: string;
  stockLimit: string;
}

let rowSeq = 0;
const newKey = () => `row-${++rowSeq}`;

function CampaignForm({ type, campaign, onClose, onSaved }: { type: CampaignType; campaign: AdminCampaign | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(campaign?.name ?? "");
  const [title, setTitle] = useState(campaign?.title ?? "");
  const [subtitle, setSubtitle] = useState(campaign?.subtitle ?? "");
  const [slug, setSlug] = useState(campaign?.slug ?? "");
  const [imageUrl, setImageUrl] = useState<string | null>(campaign?.imageUrl ?? null);
  const [linkUrl, setLinkUrl] = useState(campaign?.linkUrl ?? "");
  const [startsAt, setStartsAt] = useState(toDhakaLocalInput(campaign?.startsAt));
  const [endsAt, setEndsAt] = useState(toDhakaLocalInput(campaign?.endsAt));
  const [isActive, setIsActive] = useState(campaign?.isActive ?? true);
  const [position, setPosition] = useState(String(campaign?.position ?? 0));
  const [rows, setRows] = useState<ProductRow[]>(
    () =>
      campaign?.products?.map((p) => ({
        key: newKey(),
        productId: p.productId,
        variantId: p.variantId ?? "",
        salePrice: String(p.salePrice),
        stockLimit: p.stockLimit === null ? "" : String(p.stockLimit),
      })) ?? [],
  );
  const [local, setLocal] = useState<Record<string, string>>({});
  const m = useMutation();
  const errors = { ...m.fieldErrors, ...local };
  const isFlash = type === "FLASH_SALE";

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "নাম দিন।";
    const s = fromDhakaLocalInput(startsAt);
    const x = fromDhakaLocalInput(endsAt);
    if (!s) errs.startsAt = "শুরুর সময় দিন।";
    if (!x) errs.endsAt = "শেষের সময় দিন।";
    if (s && x && x <= s) errs.endsAt = "শেষের সময় শুরুর পরে হতে হবে।";
    if (slug.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim())) errs.slug = "শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন।";
    if (linkUrl.trim() && !LINK_RE.test(linkUrl.trim())) errs.linkUrl = "লিংক / দিয়ে বা https:// দিয়ে শুরু করুন।";
    if (!isFlash && !imageUrl) errs.imageUrl = "ব্যানারের ছবি আপলোড করুন।";
    const pos = Number(position);
    if (!Number.isInteger(pos) || pos < 0) errs.position = "০ বা তার বেশি পূর্ণসংখ্যা দিন।";
    rows.forEach((r, i) => {
      if (!/^\d+(\.\d{1,2})?$/.test(r.salePrice.trim())) errs[`products.${i}.salePrice`] = "সঠিক সেল প্রাইস দিন।";
      if (r.stockLimit.trim() && !/^[1-9]\d*$/.test(r.stockLimit.trim())) errs[`products.${i}.stockLimit`] = "১ বা তার বেশি পূর্ণসংখ্যা।";
    });
    if (isFlash && rows.length === 0) errs.products = "অন্তত একটি পণ্য যোগ করুন।";
    setLocal(errs);
    if (Object.keys(errs).length) return;

    const body = {
      type,
      name: name.trim(),
      slug: slug.trim() || null,
      title: title.trim(),
      subtitle: subtitle.trim(),
      imageUrl: imageUrl || null,
      linkUrl: linkUrl.trim() || null,
      startsAt: s,
      endsAt: x,
      isActive,
      position: pos,
      ...(isFlash
        ? {
            products: rows.map((r) => ({
              productId: r.productId,
              ...(r.variantId ? { variantId: r.variantId } : {}),
              salePrice: Number(r.salePrice),
              stockLimit: r.stockLimit.trim() ? Number(r.stockLimit) : null,
            })),
          }
        : {}),
    };
    const saved = await m.run(
      () => (campaign ? apiFetch(`/admin/campaigns/${campaign.id}`, { method: "PATCH", json: body }) : apiFetch("/admin/campaigns", { method: "POST", json: body })),
      campaign ? "হালনাগাদ হয়েছে।" : "তৈরি হয়েছে।",
    );
    if (saved !== undefined) onSaved();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !m.pending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{campaign ? `${campaign.name} সম্পাদনা` : isFlash ? "নতুন ফ্ল্যাশ সেল" : "নতুন ব্যানার"}</DialogTitle>
        </DialogHeader>
        <form id="campaign-form" noValidate onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="অভ্যন্তরীণ নাম" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} error={errors.name} required />
          <TextField label="স্লাগ (ঐচ্ছিক)" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} maxLength={120} error={errors.slug} />
          <TextField label="শিরোনাম" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} error={errors.title} />
          <TextField label="উপশিরোনাম" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} maxLength={300} error={errors.subtitle} />
          <TextField label="শুরু (বাংলাদেশ সময়)" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} error={errors.startsAt} required />
          <TextField label="শেষ (বাংলাদেশ সময়)" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} error={errors.endsAt} required />
          <TextField label="লিংক" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="/category/electronics" maxLength={500} error={errors.linkUrl} />
          <TextField label="ক্রম" inputMode="numeric" value={position} onChange={(e) => setPosition(e.target.value)} error={errors.position} />
          <div className="sm:col-span-2">
            <ImageUploadField label="ছবি" value={imageUrl} onChange={setImageUrl} error={errors.imageUrl} alt={title || name} required={!isFlash} hint="JPG, PNG বা WebP, সর্বোচ্চ ৫ MB" />
          </div>
          <div className="sm:col-span-2">
            <CheckboxField label="সক্রিয়" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          </div>
          {isFlash ? (
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-sm font-semibold text-ink-800">পণ্য ও সেল প্রাইস</legend>
              {errors.products ? (
                <p role="alert" className="mb-2 text-xs text-rose-700">
                  {errors.products}
                </p>
              ) : null}
              <ul className="flex flex-col gap-2">
                {rows.map((r, i) => (
                  <ProductRowEditor
                    key={r.key}
                    row={r}
                    index={i}
                    errors={errors}
                    onChange={(next) => setRows((all) => all.map((x) => (x.key === r.key ? next : x)))}
                    onRemove={() => setRows((all) => all.filter((x) => x.key !== r.key))}
                  />
                ))}
              </ul>
              <ProductPicker
                exclude={rows.map((r) => r.productId)}
                onPick={(p) => setRows((all) => [...all, { key: newKey(), productId: p.id, variantId: "", salePrice: "", stockLimit: "" }])}
              />
            </fieldset>
          ) : null}
        </form>
        <InlineError message={m.error} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={m.pending}>
            বাতিল
          </Button>
          <Button type="submit" form="campaign-form" disabled={m.pending} aria-busy={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            সংরক্ষণ করুন
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ProductRowEditor({
  row,
  index,
  errors,
  onChange,
  onRemove,
}: {
  row: ProductRow;
  index: number;
  errors: Record<string, string>;
  onChange: (r: ProductRow) => void;
  onRemove: () => void;
}) {
  const canRead = useCan("products:read");
  const { data: product } = useApiQuery<ProductPick>(canRead ? `/admin/products/${row.productId}` : null);
  const variants = product?.variants?.filter((v) => v.isActive !== false) ?? [];
  const err = (f: string) => errors[`products.${index}.${f}`];
  return (
    <li className="grid grid-cols-1 gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_10rem_8rem_7rem_auto] sm:items-end">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{product?.name ?? row.productId}</p>
        <p className="text-xs text-ink-500">তালিকা মূল্য: {product?.price != null ? taka(product.price) : "—"}</p>
        {err("productId") ? <p className="text-xs text-rose-700">{err("productId")}</p> : null}
      </div>
      {variants.length > 0 ? (
        <label className="flex flex-col gap-1 text-xs text-ink-600">
          ভ্যারিয়েন্ট
          <select value={row.variantId} onChange={(e) => onChange({ ...row, variantId: e.target.value })} className="rounded-lg border border-input bg-white px-2 py-1.5 text-sm">
            <option value="">সব ভ্যারিয়েন্ট</option>
            {variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label ?? v.sku}
              </option>
            ))}
          </select>
          {err("variantId") ? <span className="text-rose-700">{err("variantId")}</span> : null}
        </label>
      ) : (
        <span className="hidden sm:block" />
      )}
      <TextField label="সেল প্রাইস (৳)" inputMode="decimal" value={row.salePrice} onChange={(e) => onChange({ ...row, salePrice: e.target.value })} error={err("salePrice")} required />
      <TextField label="স্টক সীমা" inputMode="numeric" value={row.stockLimit} onChange={(e) => onChange({ ...row, stockLimit: e.target.value })} error={err("stockLimit")} />
      <Button type="button" variant="ghost" size="icon-sm" onClick={onRemove} aria-label={`${product?.name ?? "পণ্য"} সরান`}>
        <X aria-hidden />
      </Button>
    </li>
  );
}

export function ProductPicker({ exclude, onPick }: { exclude: string[]; onPick: (p: ProductPick) => void }) {
  const [q, setQ] = useState("");
  const term = q.trim();
  const debouncedTerm = useDebounced(term);
  const { data, loading, error } = useApiQuery<Page<ProductPick>>(debouncedTerm.length >= 2 ? "/admin/products" : null, { q: debouncedTerm, pageSize: 8 });
  const results = (data?.items ?? []).filter((p) => !exclude.includes(p.id));
  return (
    <div className="mt-3 rounded-lg border border-dashed border-input p-3">
      <SearchBox value={q} onChange={setQ} placeholder="পণ্যের নাম বা SKU (অন্তত ২ অক্ষর)" label="পণ্য খুঁজে যোগ করুন" />
      {term.length >= 2 ? (
        error ? (
          <p className="mt-2 text-xs text-rose-700">{error.message}</p>
        ) : (loading && !data) || debouncedTerm !== term ? (
          <p className="mt-2 text-xs text-ink-500">খোঁজা হচ্ছে…</p>
        ) : results.length === 0 ? (
          <p className="mt-2 text-xs text-ink-500">কোনো পণ্য পাওয়া যায়নি।</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {results.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                <span className="min-w-0 truncate">
                  {p.name} <span className="text-xs text-ink-500">{p.price != null ? taka(p.price) : ""}</span>
                </span>
                <Button type="button" size="xs" variant="outline" onClick={() => onPick(p)}>
                  যোগ করুন
                </Button>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}
