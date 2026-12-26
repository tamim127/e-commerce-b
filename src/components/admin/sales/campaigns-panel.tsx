"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api/client";
import { fromDhakaLocalInput, toDhakaLocalInput } from "@/lib/admin/format";
import type { AdminCampaign, CampaignType, ProductPick } from "@/lib/admin/sales-types";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import { useDebounced } from "@/lib/admin/use-debounced";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { useAdminI18n } from "../admin-i18n";
import { useCan } from "../admin-context";
import { ConfirmDialog } from "../confirm-dialog";
import { ImageUploadField } from "../image-upload";
import { CheckboxField, FilterSelect, InlineError, LoadingState, Pagination, QueryBoundary, SearchBox, StatusBadge, Table, Td, TextField, Th, Toolbar } from "../ui";

const LINK_RE = /^(\/[A-Za-z0-9\-._~/?=&%]*|https:\/\/[^\s"'<>]+)$/;

function campaignState(c: AdminCampaign): { label: string; labelEn: string; tone: "neutral" | "success" | "warning" | "danger" | "info" } {
  const now = Date.now();
  if (!c.isActive) return { label: "নিষ্ক্রিয়", labelEn: "Inactive", tone: "neutral" };
  if (Date.parse(c.startsAt) > now) return { label: "আসন্ন", labelEn: "Upcoming", tone: "info" };
  if (Date.parse(c.endsAt) <= now) return { label: "শেষ", labelEn: "Ended", tone: "neutral" };
  return { label: "চলমান", labelEn: "Running", tone: "success" };
}

export function CampaignsPanel({ type }: { type: CampaignType }) {
  const [state, setState] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminCampaign | null>(null);
  const { data, error, loading, reload } = useApiQuery<Page<AdminCampaign>>("/admin/campaigns", { type, state, page, pageSize: 20 });
  const { pick, count, dateTime } = useAdminI18n();
  const noun = pick(type === "FLASH_SALE" ? "ফ্ল্যাশ সেল" : "ব্যানার", type === "FLASH_SALE" ? "flash sale" : "banner");
  const nounTitle = type === "FLASH_SALE" ? "Flash sale" : "Banner";

  return (
    <>
      <Toolbar>
        <FilterSelect
          label={pick("সময়", "Timing")}
          value={state}
          onChange={(v) => {
            setState(v);
            setPage(1);
          }}
          options={[
            { value: "", label: pick("সব", "All") },
            { value: "running", label: pick("চলমান", "Running") },
            { value: "upcoming", label: pick("আসন্ন", "Upcoming") },
            { value: "ended", label: pick("শেষ", "Ended") },
          ]}
        />
        <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
          <Plus aria-hidden /> {pick(`নতুন ${noun}`, `New ${noun}`)}
        </Button>
      </Toolbar>
      <QueryBoundary loading={loading} error={error} empty={data ? data.items.length === 0 : undefined} onRetry={reload} emptyTitle={pick(`কোনো ${noun} নেই`, `No ${noun}s yet`)}>
        {data ? (
          <>
            <Table label={`${nounTitle} ${pick("তালিকা", "list")}`}>
              <thead>
                <tr>
                  <Th>{pick("নাম", "Name")}</Th>
                  <Th>{pick("সময়", "Timing")}</Th>
                  {type === "FLASH_SALE" ? <Th className="text-right">{pick("পণ্য", "Products")}</Th> : <Th>{pick("লিংক", "Link")}</Th>}
                  <Th>{pick("অবস্থা", "Status")}</Th>
                  <Th>
                    <span className="sr-only">{pick("কাজ", "Action")}</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((c) => {
                  const s = campaignState(c);
                  return (
                    <tr key={c.id}>
                      <Td>
                        <p className="font-medium">{c.name}</p>
                        {c.title ? <p className="text-xs text-ink-500">{c.title}</p> : null}
                      </Td>
                      <Td className="text-xs whitespace-nowrap">
                        {dateTime(c.startsAt)} – {dateTime(c.endsAt)}
                      </Td>
                      {type === "FLASH_SALE" ? (
                        <Td className="text-right tabular-nums">{count(c.productCount ?? 0)}</Td>
                      ) : (
                        <Td className="text-xs">{c.linkUrl ?? "—"}</Td>
                      )}
                      <Td>
                        <StatusBadge label={pick(s.label, s.labelEn)} tone={s.tone} />
                      </Td>
                      <Td className="text-right whitespace-nowrap">
                        <Button variant="ghost" size="icon-sm" onClick={() => setEditing(c.id)} aria-label={pick(`${c.name} সম্পাদনা`, `Edit ${c.name}`)}>
                          <Pencil aria-hidden />
                        </Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => setDeleting(c)} aria-label={pick(`${c.name} মুছুন`, `Delete ${c.name}`)}>
                          <Trash2 className="text-rose-700" aria-hidden />
                        </Button>
                      </Td>
                    </tr>
                  );
                })}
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
        title={pick(`${noun} মুছবেন?`, `Delete this ${noun}?`)}
        description={
          deleting
            ? pick(`"${deleting.name}" মুছে ফেলা হবে। এটি ফিরিয়ে আনা যাবে না।`, `"${deleting.name}" will be deleted. This cannot be undone.`)
            : undefined
        }
        confirmLabel={pick("মুছুন", "Delete")}
        onConfirm={async () => {
          if (!deleting) return;
          await apiFetch(`/admin/campaigns/${deleting.id}`, { method: "DELETE" });
          toast.success(pick(`${noun} মুছে ফেলা হয়েছে।`, `${nounTitle} deleted.`));
          setDeleting(null);
          reload();
        }}
      />
    </>
  );
}

function CampaignEditLoader({ id, type, onClose, onSaved }: { id: string; type: CampaignType; onClose: () => void; onSaved: () => void }) {
  const { data, error, reload } = useApiQuery<AdminCampaign>(`/admin/campaigns/${id}`);
  const { pick } = useAdminI18n();
  if (data && data.id === id) return <CampaignForm type={type} campaign={data} onClose={onClose} onSaved={onSaved} />;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{pick("লোড হচ্ছে", "Loading")}</DialogTitle>
        </DialogHeader>
        {error ? (
          <>
            <InlineError message={error.message} />
            <Button variant="outline" onClick={reload}>
              {pick("আবার চেষ্টা করুন", "Try again")}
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
  const { pick } = useAdminI18n();
  const errors = { ...m.fieldErrors, ...local };
  const isFlash = type === "FLASH_SALE";

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = pick("নাম দিন।", "Enter a name.");
    const s = fromDhakaLocalInput(startsAt);
    const x = fromDhakaLocalInput(endsAt);
    if (!s) errs.startsAt = pick("শুরুর সময় দিন।", "Enter a start time.");
    if (!x) errs.endsAt = pick("শেষের সময় দিন।", "Enter an end time.");
    if (s && x && x <= s) errs.endsAt = pick("শেষের সময় শুরুর পরে হতে হবে।", "The end time must be after the start time.");
    if (slug.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim()))
      errs.slug = pick("শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন।", "Lowercase English letters, digits and hyphens only.");
    if (linkUrl.trim() && !LINK_RE.test(linkUrl.trim())) errs.linkUrl = pick("লিংক / দিয়ে বা https:// দিয়ে শুরু করুন।", "Start the link with / or https://.");
    if (!isFlash && !imageUrl) errs.imageUrl = pick("ব্যানারের ছবি আপলোড করুন।", "Upload a banner image.");
    const pos = Number(position);
    if (!Number.isInteger(pos) || pos < 0) errs.position = pick("০ বা তার বেশি পূর্ণসংখ্যা দিন।", "Enter a whole number of 0 or more.");
    rows.forEach((r, i) => {
      if (!/^\d+(\.\d{1,2})?$/.test(r.salePrice.trim())) errs[`products.${i}.salePrice`] = pick("সঠিক সেল প্রাইস দিন।", "Enter a valid sale price.");
      if (r.stockLimit.trim() && !/^[1-9]\d*$/.test(r.stockLimit.trim()))
        errs[`products.${i}.stockLimit`] = pick("১ বা তার বেশি পূর্ণসংখ্যা।", "A whole number of 1 or more.");
    });
    if (isFlash && rows.length === 0) errs.products = pick("অন্তত একটি পণ্য যোগ করুন।", "Add at least one product.");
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
      () =>
        campaign
          ? apiFetch(`/admin/campaigns/${campaign.id}`, { method: "PATCH", json: body })
          : apiFetch("/admin/campaigns", { method: "POST", json: body }),
      campaign ? pick("হালনাগাদ হয়েছে।", "Updated.") : pick("তৈরি হয়েছে।", "Created."),
    );
    if (saved !== undefined) onSaved();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !m.pending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {campaign
              ? pick(`${campaign.name} সম্পাদনা`, `Edit ${campaign.name}`)
              : isFlash
                ? pick("নতুন ফ্ল্যাশ সেল", "New flash sale")
                : pick("নতুন ব্যানার", "New banner")}
          </DialogTitle>
        </DialogHeader>
        <form id="campaign-form" noValidate onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            label={pick("অভ্যন্তরীণ নাম", "Internal name")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            error={errors.name}
            required
          />
          <TextField
            label={pick("স্লাগ (ঐচ্ছিক)", "Slug (optional)")}
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase())}
            maxLength={120}
            error={errors.slug}
          />
          <TextField label={pick("শিরোনাম", "Title")} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} error={errors.title} />
          <TextField label={pick("উপশিরোনাম", "Subtitle")} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} maxLength={300} error={errors.subtitle} />
          <TextField
            label={pick("শুরু (বাংলাদেশ সময়)", "Start (Bangladesh time)")}
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
            error={errors.startsAt}
            required
          />
          <TextField
            label={pick("শেষ (বাংলাদেশ সময়)", "End (Bangladesh time)")}
            type="datetime-local"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
            error={errors.endsAt}
            required
          />
          <TextField
            label={pick("লিংক", "Link")}
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="/category/electronics"
            maxLength={500}
            error={errors.linkUrl}
          />
          <TextField label={pick("ক্রম", "Order")} inputMode="numeric" value={position} onChange={(e) => setPosition(e.target.value)} error={errors.position} />
          <div className="sm:col-span-2">
            <ImageUploadField
              label={pick("ছবি", "Image")}
              value={imageUrl}
              onChange={setImageUrl}
              error={errors.imageUrl}
              alt={title || name}
              required={!isFlash}
              hint={pick("JPG, PNG বা WebP, সর্বোচ্চ ৫ MB", "JPG, PNG or WebP, up to 5 MB")}
            />
          </div>
          <div className="sm:col-span-2">
            <CheckboxField label={pick("সক্রিয়", "Active")} checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          </div>
          {isFlash ? (
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-sm font-semibold text-ink-800">{pick("পণ্য ও সেল প্রাইস", "Products and sale prices")}</legend>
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
            {pick("বাতিল", "Cancel")}
          </Button>
          <Button type="submit" form="campaign-form" disabled={m.pending} aria-busy={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {pick("সংরক্ষণ করুন", "Save")}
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
  const { pick, taka } = useAdminI18n();
  const variants = product?.variants?.filter((v) => v.isActive !== false) ?? [];
  const err = (f: string) => errors[`products.${index}.${f}`];
  const name = product?.name ?? pick("পণ্য", "product");
  return (
    <li className="grid grid-cols-1 gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_10rem_8rem_7rem_auto] sm:items-end">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{product?.name ?? row.productId}</p>
        <p className="text-xs text-ink-500">
          {pick("তালিকা মূল্য:", "List price:")} {product?.price != null ? taka(product.price) : "—"}
        </p>
        {err("productId") ? <p className="text-xs text-rose-700">{err("productId")}</p> : null}
      </div>
      {variants.length > 0 ? (
        <label className="flex flex-col gap-1 text-xs text-ink-600">
          {pick("ভ্যারিয়েন্ট", "Variant")}
          <select value={row.variantId} onChange={(e) => onChange({ ...row, variantId: e.target.value })} className="rounded-lg border border-input bg-white px-2 py-1.5 text-sm">
            <option value="">{pick("সব ভ্যারিয়েন্ট", "All variants")}</option>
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
      <TextField
        label={pick("সেল প্রাইস (৳)", "Sale price (৳)")}
        inputMode="decimal"
        value={row.salePrice}
        onChange={(e) => onChange({ ...row, salePrice: e.target.value })}
        error={err("salePrice")}
        required
      />
      <TextField
        label={pick("স্টক সীমা", "Stock limit")}
        inputMode="numeric"
        value={row.stockLimit}
        onChange={(e) => onChange({ ...row, stockLimit: e.target.value })}
        error={err("stockLimit")}
      />
      <Button type="button" variant="ghost" size="icon-sm" onClick={onRemove} aria-label={pick(`${name} সরান`, `Remove ${name}`)}>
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
  const { pick, taka } = useAdminI18n();
  return (
    <div className="mt-3 rounded-lg border border-dashed border-input p-3">
      <SearchBox
        value={q}
        onChange={setQ}
        placeholder={pick("পণ্যের নাম বা SKU (অন্তত ২ অক্ষর)", "Product name or SKU (at least 2 characters)")}
        label={pick("পণ্য খুঁজে যোগ করুন", "Find and add a product")}
      />
      {term.length >= 2 ? (
        error ? (
          <p className="mt-2 text-xs text-rose-700">{error.message}</p>
        ) : (loading && !data) || debouncedTerm !== term ? (
          <p className="mt-2 text-xs text-ink-500">{pick("খোঁজা হচ্ছে…", "Searching…")}</p>
        ) : results.length === 0 ? (
          <p className="mt-2 text-xs text-ink-500">{pick("কোনো পণ্য পাওয়া যায়নি।", "No products found.")}</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {results.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                <span className="min-w-0 truncate">
                  {p.name} <span className="text-xs text-ink-500">{p.price != null ? taka(p.price) : ""}</span>
                </span>
                <Button type="button" size="xs" variant="outline" onClick={() => onPick(p)}>
                  {pick("যোগ করুন", "Add")}
                </Button>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}
