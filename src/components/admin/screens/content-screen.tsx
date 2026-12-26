"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fromDhakaLocalInput, PAGE_STATUS, toDhakaLocalInput } from "@/lib/admin/format";
import { apiFetch, useApiQuery, type Page } from "@/lib/admin/use-api";
import { useDebounced } from "@/lib/admin/use-debounced";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { useAdminI18n } from "../admin-i18n";
import { ConfirmDialog } from "../confirm-dialog";
import { ImageUploadField } from "../image-upload";
import { RequirePermission } from "../require-permission";
import { TabPanel, Tabs } from "../tabs";
import {
  Card,
  CheckboxField,
  FilterSelect,
  InlineError,
  PageHeader,
  Pagination,
  QueryBoundary,
  SearchBox,
  SelectField,
  StatusBadge,
  Table,
  Td,
  TextAreaField,
  TextField,
  Th,
  Toolbar,
} from "../ui";

// ---------------------------------------------------------------- Pages

interface PageRow {
  id: string;
  slug: string;
  title: string;
  status: "DRAFT" | "PUBLISHED";
  publishedAt: string | null;
  updatedAt: string;
}
interface PageFull extends PageRow {
  body: string;
  seoTitle: string | null;
  seoDescription: string | null;
}

function PageEditor({ page, onClose }: { page: PageFull | null; onClose: (saved: boolean) => void }) {
  const [v, setV] = useState({
    slug: page?.slug ?? "",
    title: page?.title ?? "",
    body: page?.body ?? "",
    seoTitle: page?.seoTitle ?? "",
    seoDescription: page?.seoDescription ?? "",
    status: page?.status ?? "DRAFT",
  });
  const m = useMutation();
  const { pick } = useAdminI18n();
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const res = await m.run(
      () =>
        page
          ? apiFetch<PageFull>(`/admin/content/pages/${page.id}`, { method: "PATCH", json: v })
          : apiFetch<PageFull>("/admin/content/pages", { method: "POST", json: v }),
      page ? pick("পেজ হালনাগাদ হয়েছে", "Page updated") : pick("পেজ তৈরি হয়েছে", "Page created"),
    );
    if (res) onClose(true);
  }

  return (
    <Card title={page ? pick("পেজ সম্পাদনা", "Edit page") : pick("নতুন পেজ", "New page")}>
      <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextField label={pick("শিরোনাম", "Title")} required value={v.title} onChange={set("title")} maxLength={160} error={m.fieldErrors.title} />
        <TextField
          label={pick("স্লাগ (URL)", "Slug (URL)")}
          required
          value={v.slug}
          onChange={set("slug")}
          maxLength={80}
          hint={pick(
            "যেমন: return-policy (ছোট হাতের ইংরেজি, সংখ্যা ও হাইফেন)",
            "e.g. return-policy (lowercase English letters, digits and hyphens)",
          )}
          error={m.fieldErrors.slug}
        />
        <TextAreaField
          label={pick("বিষয়বস্তু", "Content")}
          className="md:col-span-2"
          rows={14}
          value={v.body}
          onChange={set("body")}
          maxLength={50000}
          hint={pick("সাধারণ লেখা বা Markdown। HTML কোড হিসেবে দেখানো হবে না।", "Plain text or Markdown. HTML code is not shown as code.")}
          error={m.fieldErrors.body}
        />
        <TextField label={pick("SEO শিরোনাম", "SEO title")} value={v.seoTitle} onChange={set("seoTitle")} maxLength={70} error={m.fieldErrors.seoTitle} />
        <TextField
          label={pick("SEO বিবরণ", "SEO description")}
          value={v.seoDescription}
          onChange={set("seoDescription")}
          maxLength={200}
          error={m.fieldErrors.seoDescription}
        />
        <SelectField
          label={pick("অবস্থা", "Status")}
          value={v.status}
          onChange={set("status")}
          options={[
            { value: "DRAFT", label: pick("খসড়া (প্রকাশিত নয়)", "Draft (not published)") },
            { value: "PUBLISHED", label: pick("প্রকাশিত", "Published") },
          ]}
          error={m.fieldErrors.status}
        />
        <div className="md:col-span-2">
          <InlineError message={m.error} />
        </div>
        <div className="flex gap-2 md:col-span-2">
          <Button type="submit" disabled={m.pending} aria-busy={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {pick("সংরক্ষণ করুন", "Save")}
          </Button>
          <Button type="button" variant="outline" onClick={() => onClose(false)} disabled={m.pending}>
            {pick("বাতিল", "Cancel")}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PagesTab() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [pageNo, setPageNo] = useState(1);
  const debouncedQ = useDebounced(q.trim());
  const list = useApiQuery<Page<PageRow>>("/admin/content/pages", { q: debouncedQ, status, page: pageNo, pageSize: 20 });
  const [editing, setEditing] = useState<PageFull | "new" | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<PageRow | null>(null);
  const { pick, status: badge, dateTime } = useAdminI18n();

  async function openEditor(id: string) {
    setLoadingId(id);
    try {
      setEditing(await apiFetch<PageFull>(`/admin/content/pages/${id}`));
    } catch {
      toast.error(pick("পেজটি খোলা যায়নি। আবার চেষ্টা করুন।", "Could not open the page. Try again."));
    } finally {
      setLoadingId(null);
    }
  }

  if (editing) {
    return (
      <PageEditor
        page={editing === "new" ? null : editing}
        onClose={(saved) => {
          setEditing(null);
          if (saved) list.reload();
        }}
      />
    );
  }

  return (
    <Card>
      <Toolbar>
        <SearchBox
          value={q}
          onChange={(v) => {
            setQ(v);
            setPageNo(1);
          }}
          placeholder={pick("শিরোনাম বা স্লাগ", "Title or slug")}
        />
        <FilterSelect
          label={pick("অবস্থা", "Status")}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPageNo(1);
          }}
          options={[
            { value: "", label: pick("সব", "All") },
            { value: "PUBLISHED", label: pick("প্রকাশিত", "Published") },
            { value: "DRAFT", label: pick("খসড়া", "Draft") },
          ]}
        />
        <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
          <Plus aria-hidden /> {pick("নতুন পেজ", "New page")}
        </Button>
      </Toolbar>
      <QueryBoundary
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        empty={list.data ? list.data.items.length === 0 : undefined}
        emptyTitle={pick("কোনো পেজ নেই", "No pages")}
        emptyDescription={pick(
          "রিটার্ন নীতি, শর্তাবলি, গোপনীয়তা নীতির মতো পেজ এখানে তৈরি করুন।",
          "Create pages such as the return policy, terms and privacy policy here.",
        )}
      >
        <Table label={pick("পেজসমূহ", "Pages")}>
          <thead>
            <tr>
              <Th>{pick("শিরোনাম", "Title")}</Th>
              <Th>{pick("স্লাগ", "Slug")}</Th>
              <Th>{pick("অবস্থা", "Status")}</Th>
              <Th>{pick("হালনাগাদ", "Updated")}</Th>
              <Th className="text-right">{pick("কাজ", "Action")}</Th>
            </tr>
          </thead>
          <tbody>
            {list.data?.items.map((p) => (
              <tr key={p.id}>
                <Td className="font-medium">{p.title}</Td>
                <Td className="font-mono text-xs">/{p.slug}</Td>
                <Td>
                  <StatusBadge {...badge(PAGE_STATUS, p.status)} />
                </Td>
                <Td className="whitespace-nowrap">{dateTime(p.updatedAt)}</Td>
                <Td className="text-right whitespace-nowrap">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openEditor(p.id)}
                    disabled={loadingId === p.id}
                    aria-label={pick(`${p.title} সম্পাদনা`, `Edit ${p.title}`)}
                  >
                    {loadingId === p.id ? <Loader2 className="animate-spin" aria-hidden /> : <Pencil aria-hidden />} {pick("সম্পাদনা", "Edit")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-rose-700"
                    onClick={() => setToDelete(p)}
                    aria-label={pick(`${p.title} মুছুন`, `Delete ${p.title}`)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        {list.data ? <Pagination page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onPage={setPageNo} /> : null}
      </QueryBoundary>
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={pick("পেজটি মুছবেন?", "Delete this page?")}
        description={
          toDelete
            ? pick(
                `“${toDelete.title}” স্থায়ীভাবে মুছে যাবে এবং /${toDelete.slug} লিংকটি আর কাজ করবে না।`,
                `“${toDelete.title}” will be permanently deleted and the /${toDelete.slug} link will stop working.`,
              )
            : undefined
        }
        confirmLabel={pick("মুছে ফেলুন", "Delete")}
        onConfirm={async () => {
          if (!toDelete) return;
          await apiFetch(`/admin/content/pages/${toDelete.id}`, { method: "DELETE" });
          toast.success(pick("পেজ মুছে ফেলা হয়েছে", "Page deleted"));
          list.reload();
        }}
      />
    </Card>
  );
}

// ---------------------------------------------------------------- Ordered lists (banners, sections)

async function saveOrder(path: string, ids: string[]) {
  await apiFetch(path, { method: "PUT", json: { ids } });
}

function MoveButtons({ index, total, onMove, label }: { index: number; total: number; onMove: (from: number, to: number) => void; label: string }) {
  const { pick } = useAdminI18n();
  return (
    <span className="inline-flex">
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={index === 0}
        onClick={() => onMove(index, index - 1)}
        aria-label={pick(`${label} উপরে সরান`, `Move ${label} up`)}
      >
        <ArrowUp aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={index === total - 1}
        onClick={() => onMove(index, index + 1)}
        aria-label={pick(`${label} নিচে সরান`, `Move ${label} down`)}
      >
        <ArrowDown aria-hidden />
      </Button>
    </span>
  );
}

// ---------------------------------------------------------------- Banners

interface Banner {
  id: string;
  title: string;
  subtitle: string | null;
  imageUrl: string;
  mobileImageUrl: string | null;
  linkUrl: string | null;
  ctaLabel: string | null;
  altText: string;
  position: number;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

function BannerDialog({ banner, open, onClose }: { banner: Banner | null; open: boolean; onClose: (saved: boolean) => void }) {
  const [v, setV] = useState({
    title: banner?.title ?? "",
    subtitle: banner?.subtitle ?? "",
    imageUrl: banner?.imageUrl ?? null,
    mobileImageUrl: banner?.mobileImageUrl ?? null,
    linkUrl: banner?.linkUrl ?? "",
    ctaLabel: banner?.ctaLabel ?? "",
    altText: banner?.altText ?? "",
    active: banner?.active ?? true,
    startsAt: toDhakaLocalInput(banner?.startsAt),
    endsAt: toDhakaLocalInput(banner?.endsAt),
  });
  const m = useMutation();
  const { pick } = useAdminI18n();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = {
      title: v.title,
      subtitle: v.subtitle,
      imageUrl: v.imageUrl ?? "",
      mobileImageUrl: v.mobileImageUrl ?? "",
      linkUrl: v.linkUrl,
      ctaLabel: v.ctaLabel,
      altText: v.altText,
      active: v.active,
      startsAt: fromDhakaLocalInput(v.startsAt),
      endsAt: fromDhakaLocalInput(v.endsAt),
    };
    const res = await m.run(
      () =>
        banner
          ? apiFetch(`/admin/content/banners/${banner.id}`, { method: "PATCH", json: body })
          : apiFetch("/admin/content/banners", { method: "POST", json: body }),
      banner ? pick("ব্যানার হালনাগাদ হয়েছে", "Banner updated") : pick("ব্যানার যোগ হয়েছে", "Banner added"),
    );
    if (res !== undefined) onClose(true);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !m.pending && onClose(false)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{banner ? pick("ব্যানার সম্পাদনা", "Edit banner") : pick("নতুন হিরো ব্যানার", "New hero banner")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ImageUploadField
            label={pick("ছবি (ডেস্কটপ)", "Image (desktop)")}
            required
            value={v.imageUrl}
            alt={v.altText}
            onChange={(url) => setV((s) => ({ ...s, imageUrl: url }))}
            error={m.fieldErrors.imageUrl}
            hint={pick("প্রস্তাবিত অনুপাত ৩:১, সর্বোচ্চ ৫ MB", "Recommended ratio 3:1, up to 5 MB")}
          />
          <ImageUploadField
            label={pick("ছবি (মোবাইল, ঐচ্ছিক)", "Image (mobile, optional)")}
            value={v.mobileImageUrl}
            alt={v.altText}
            onChange={(url) => setV((s) => ({ ...s, mobileImageUrl: url }))}
            error={m.fieldErrors.mobileImageUrl}
          />
          <TextField
            label={pick("শিরোনাম", "Title")}
            required
            value={v.title}
            maxLength={120}
            onChange={(e) => setV((s) => ({ ...s, title: e.target.value }))}
            error={m.fieldErrors.title}
          />
          <TextField
            label={pick("উপশিরোনাম", "Subtitle")}
            value={v.subtitle}
            maxLength={200}
            onChange={(e) => setV((s) => ({ ...s, subtitle: e.target.value }))}
            error={m.fieldErrors.subtitle}
          />
          <TextField
            label={pick("ছবির বিকল্প লেখা", "Image alt text")}
            required
            value={v.altText}
            maxLength={200}
            hint={pick("স্ক্রিন রিডারের জন্য ছবির বর্ণনা", "Description of the image for screen readers")}
            onChange={(e) => setV((s) => ({ ...s, altText: e.target.value }))}
            error={m.fieldErrors.altText}
          />
          <TextField
            label={pick("লিংক", "Link")}
            value={v.linkUrl}
            maxLength={500}
            hint={pick("যেমন: /category/electronics", "e.g. /category/electronics")}
            onChange={(e) => setV((s) => ({ ...s, linkUrl: e.target.value }))}
            error={m.fieldErrors.linkUrl}
          />
          <TextField
            label={pick("বাটনের লেখা", "Button text")}
            value={v.ctaLabel}
            maxLength={40}
            onChange={(e) => setV((s) => ({ ...s, ctaLabel: e.target.value }))}
            error={m.fieldErrors.ctaLabel}
          />
          <div className="flex items-end">
            <CheckboxField label={pick("সক্রিয়", "Active")} checked={v.active} onChange={(e) => setV((s) => ({ ...s, active: e.target.checked }))} />
          </div>
          <TextField
            label={pick("শুরু (ঐচ্ছিক)", "Start (optional)")}
            type="datetime-local"
            value={v.startsAt}
            onChange={(e) => setV((s) => ({ ...s, startsAt: e.target.value }))}
            error={m.fieldErrors.startsAt}
            hint={pick("বাংলাদেশ সময়", "Bangladesh time")}
          />
          <TextField
            label={pick("শেষ (ঐচ্ছিক)", "End (optional)")}
            type="datetime-local"
            value={v.endsAt}
            onChange={(e) => setV((s) => ({ ...s, endsAt: e.target.value }))}
            error={m.fieldErrors.endsAt}
          />
          <div className="sm:col-span-2">
            <InlineError message={m.error} />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onClose(false)} disabled={m.pending}>
              {pick("বাতিল", "Cancel")}
            </Button>
            <Button type="submit" disabled={m.pending} aria-busy={m.pending}>
              {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {pick("সংরক্ষণ করুন", "Save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BannersTab() {
  const list = useApiQuery<Banner[]>("/admin/content/banners");
  const [dialog, setDialog] = useState<{ banner: Banner | null; key: number } | null>(null);
  const [toDelete, setToDelete] = useState<Banner | null>(null);
  const [ordering, setOrdering] = useState(false);
  const items = list.data ?? [];
  const { pick, dateTime } = useAdminI18n();

  async function move(from: number, to: number) {
    const ids = items.map((b) => b.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    setOrdering(true);
    try {
      await saveOrder("/admin/content/banners/order", ids);
      list.reload();
    } catch {
      toast.error(pick("ক্রম পরিবর্তন করা যায়নি।", "Could not change the order."));
    } finally {
      setOrdering(false);
    }
  }

  return (
    <Card>
      <Toolbar>
        <p className="text-sm text-ink-600">
          {pick(
            "হোমপেজের বড় স্লাইডার ব্যানার। সক্রিয় ও সময়সীমার মধ্যে থাকা ব্যানারই দেখানো হয়।",
            "Large slider banners on the home page. Only active banners within their schedule are shown.",
          )}
        </p>
        <Button className="sm:ml-auto" onClick={() => setDialog({ banner: null, key: Date.now() })}>
          <Plus aria-hidden /> {pick("নতুন ব্যানার", "New banner")}
        </Button>
      </Toolbar>
      <QueryBoundary
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        empty={list.data ? items.length === 0 : undefined}
        emptyTitle={pick("কোনো হিরো ব্যানার নেই", "No hero banners")}
      >
        <ul className="divide-y divide-border" aria-busy={ordering}>
          {items.map((b, i) => (
            <li key={b.id} className="flex flex-wrap items-center gap-3 py-3">
              <Image src={b.imageUrl} alt="" width={112} height={56} unoptimized className="h-14 w-28 rounded-md border border-border object-cover" />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink-900">{b.title}</p>
                <p className="text-xs text-ink-500">
                  {b.linkUrl ?? pick("লিংক নেই", "No link")} ·{" "}
                  {b.startsAt || b.endsAt
                    ? `${dateTime(b.startsAt)} – ${dateTime(b.endsAt)}`
                    : pick("সবসময়", "Always")}
                </p>
              </div>
              <StatusBadge tone={b.active ? "success" : "neutral"} label={b.active ? pick("সক্রিয়", "Active") : pick("নিষ্ক্রিয়", "Inactive")} />
              <MoveButtons index={i} total={items.length} onMove={move} label={b.title} />
              <Button variant="ghost" size="sm" onClick={() => setDialog({ banner: b, key: Date.now() })} aria-label={pick(`${b.title} সম্পাদনা`, `Edit ${b.title}`)}>
                <Pencil aria-hidden /> {pick("সম্পাদনা", "Edit")}
              </Button>
              <Button variant="ghost" size="sm" className="text-rose-700" onClick={() => setToDelete(b)} aria-label={pick(`${b.title} মুছুন`, `Delete ${b.title}`)}>
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      </QueryBoundary>
      {dialog ? (
        <BannerDialog
          key={dialog.key}
          open
          banner={dialog.banner}
          onClose={(saved) => {
            setDialog(null);
            if (saved) list.reload();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={pick("ব্যানারটি মুছবেন?", "Delete this banner?")}
        description={
          toDelete
            ? pick(`“${toDelete.title}” হোমপেজ থেকে সরিয়ে স্থায়ীভাবে মুছে যাবে।`, `“${toDelete.title}” will be removed from the home page and permanently deleted.`)
            : undefined
        }
        confirmLabel={pick("মুছে ফেলুন", "Delete")}
        onConfirm={async () => {
          if (!toDelete) return;
          await apiFetch(`/admin/content/banners/${toDelete.id}`, { method: "DELETE" });
          toast.success(pick("ব্যানার মুছে ফেলা হয়েছে", "Banner deleted"));
          list.reload();
        }}
      />
    </Card>
  );
}

// ---------------------------------------------------------------- Home sections

interface Section {
  id: string;
  key: string;
  title: string;
  subtitle: string | null;
  type: "PRODUCT_LIST" | "CATEGORY_GRID" | "RICH_TEXT";
  config: Record<string, unknown>;
  enabled: boolean;
}

const SECTION_TYPES = [
  { value: "PRODUCT_LIST", label: "পণ্যের তালিকা", labelEn: "Product list" },
  { value: "CATEGORY_GRID", label: "ক্যাটাগরি গ্রিড", labelEn: "Category grid" },
  { value: "RICH_TEXT", label: "লেখা", labelEn: "Text" },
];
const SOURCES = [
  { value: "featured", label: "ফিচারড পণ্য", labelEn: "Featured products" },
  { value: "new", label: "নতুন পণ্য", labelEn: "New products" },
  { value: "bestseller", label: "বেস্টসেলার", labelEn: "Best sellers" },
  { value: "deals", label: "অফার / ছাড়", labelEn: "Offers / discounts" },
  { value: "category", label: "নির্দিষ্ট ক্যাটাগরি", labelEn: "A specific category" },
  { value: "manual", label: "নির্বাচিত পণ্য (আইডি)", labelEn: "Selected products (IDs)" },
];

function SectionDialog({ section, onClose }: { section: Section | null; onClose: (saved: boolean) => void }) {
  const c = section?.config ?? {};
  const [v, setV] = useState({
    key: section?.key ?? "",
    title: section?.title ?? "",
    subtitle: section?.subtitle ?? "",
    type: section?.type ?? "PRODUCT_LIST",
    enabled: section?.enabled ?? true,
    source: typeof c.source === "string" ? c.source : "new",
    categorySlug: typeof c.categorySlug === "string" ? c.categorySlug : "",
    productIds: Array.isArray(c.productIds) ? (c.productIds as string[]).join("\n") : "",
    categorySlugs: Array.isArray(c.categorySlugs) ? (c.categorySlugs as string[]).join(", ") : "",
    limit: typeof c.limit === "number" ? String(c.limit) : "8",
    body: typeof c.body === "string" ? c.body : "",
  });
  const m = useMutation();
  const { pick } = useAdminI18n();
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  function config(): Record<string, unknown> {
    const limit = Number(v.limit);
    if (v.type === "RICH_TEXT") return { body: v.body };
    if (v.type === "CATEGORY_GRID") {
      const slugs = v.categorySlugs
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      return { ...(slugs.length ? { categorySlugs: slugs } : {}), limit };
    }
    return {
      source: v.source,
      limit,
      ...(v.source === "category" ? { categorySlug: v.categorySlug.trim() } : {}),
      ...(v.source === "manual" ? { productIds: v.productIds.split(/[\s,]+/).filter(Boolean) } : {}),
    };
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = { key: v.key, title: v.title, subtitle: v.subtitle, type: v.type, enabled: v.enabled, config: config() };
    const res = await m.run(
      () =>
        section
          ? apiFetch(`/admin/content/home-sections/${section.id}`, { method: "PATCH", json: body })
          : apiFetch("/admin/content/home-sections", { method: "POST", json: body }),
      section ? pick("সেকশন হালনাগাদ হয়েছে", "Section updated") : pick("সেকশন যোগ হয়েছে", "Section added"),
    );
    if (res !== undefined) onClose(true);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !m.pending && onClose(false)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{section ? pick("সেকশন সম্পাদনা", "Edit section") : pick("নতুন হোম সেকশন", "New home section")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label={pick("শিরোনাম", "Title")} required value={v.title} maxLength={120} onChange={set("title")} error={m.fieldErrors.title} />
          <TextField
            label={pick("কী", "Key")}
            required
            value={v.key}
            maxLength={60}
            onChange={set("key")}
            hint={pick("যেমন: new-arrivals", "e.g. new-arrivals")}
            error={m.fieldErrors.key}
          />
          <TextField
            label={pick("উপশিরোনাম", "Subtitle")}
            value={v.subtitle}
            maxLength={200}
            onChange={set("subtitle")}
            error={m.fieldErrors.subtitle}
            className="sm:col-span-2"
          />
          <SelectField
            label={pick("ধরন", "Type")}
            value={v.type}
            onChange={set("type")}
            options={SECTION_TYPES.map((o) => ({ value: o.value, label: pick(o.label, o.labelEn) }))}
            error={m.fieldErrors.type}
          />
          {v.type !== "RICH_TEXT" ? (
            <TextField label={pick("সর্বোচ্চ সংখ্যা", "Maximum items")} type="number" min={1} max={24} value={v.limit} onChange={set("limit")} />
          ) : (
            <span />
          )}
          {v.type === "PRODUCT_LIST" ? (
            <>
              <SelectField
                label={pick("পণ্যের উৎস", "Product source")}
                value={v.source}
                onChange={set("source")}
                options={SOURCES.map((o) => ({ value: o.value, label: pick(o.label, o.labelEn) }))}
              />
              {v.source === "category" ? (
                <TextField label={pick("ক্যাটাগরির স্লাগ", "Category slug")} value={v.categorySlug} onChange={set("categorySlug")} />
              ) : (
                <span />
              )}
              {v.source === "manual" ? (
                <TextAreaField
                  label={pick("পণ্যের আইডি", "Product IDs")}
                  className="sm:col-span-2"
                  value={v.productIds}
                  onChange={set("productIds")}
                  hint={pick("প্রতি লাইনে একটি পণ্যের আইডি (পণ্য পেজের URL থেকে)", "One product ID per line (from the product page URL)")}
                />
              ) : null}
            </>
          ) : null}
          {v.type === "CATEGORY_GRID" ? (
            <TextField
              label={pick("ক্যাটাগরির স্লাগ (ঐচ্ছিক)", "Category slugs (optional)")}
              className="sm:col-span-2"
              value={v.categorySlugs}
              onChange={set("categorySlugs")}
              hint={pick("কমা দিয়ে আলাদা করুন; খালি রাখলে প্রধান ক্যাটাগরিগুলো দেখানো হবে", "Separate with commas. If empty, main categories are shown.")}
            />
          ) : null}
          {v.type === "RICH_TEXT" ? (
            <TextAreaField
              label={pick("লেখা", "Text")}
              className="sm:col-span-2"
              rows={6}
              maxLength={5000}
              value={v.body}
              onChange={set("body")}
            />
          ) : null}
          {m.fieldErrors.config ? (
            <p className="text-xs text-rose-700 sm:col-span-2" role="alert">
              {m.fieldErrors.config}
            </p>
          ) : null}
          <div className="sm:col-span-2">
            <CheckboxField
              label={pick("হোমপেজে দেখান", "Show on home page")}
              checked={v.enabled}
              onChange={(e) => setV((s) => ({ ...s, enabled: e.target.checked }))}
            />
          </div>
          <div className="sm:col-span-2">
            <InlineError message={m.error} />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onClose(false)} disabled={m.pending}>
              {pick("বাতিল", "Cancel")}
            </Button>
            <Button type="submit" disabled={m.pending} aria-busy={m.pending}>
              {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {pick("সংরক্ষণ করুন", "Save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SectionsTab() {
  const list = useApiQuery<Section[]>("/admin/content/home-sections");
  const [dialog, setDialog] = useState<{ section: Section | null; key: number } | null>(null);
  const [toDelete, setToDelete] = useState<Section | null>(null);
  const items = list.data ?? [];
  const { pick, count } = useAdminI18n();

  async function move(from: number, to: number) {
    const ids = items.map((s) => s.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    try {
      await saveOrder("/admin/content/home-sections/order", ids);
      list.reload();
    } catch {
      toast.error(pick("ক্রম পরিবর্তন করা যায়নি।", "Could not change the order."));
    }
  }

  return (
    <Card>
      <Toolbar>
        <p className="text-sm text-ink-600">{pick("হোমপেজের সেকশনগুলো এই ক্রমে দেখানো হবে।", "Home page sections are shown in this order.")}</p>
        <Button className="sm:ml-auto" onClick={() => setDialog({ section: null, key: Date.now() })}>
          <Plus aria-hidden /> {pick("নতুন সেকশন", "New section")}
        </Button>
      </Toolbar>
      <QueryBoundary
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        empty={list.data ? items.length === 0 : undefined}
        emptyTitle={pick("কোনো হোম সেকশন নেই", "No home sections")}
      >
        <ul className="divide-y divide-border">
          {items.map((s, i) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="w-6 text-center text-sm text-ink-500 tabular-nums">{count(i + 1)}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink-900">{s.title}</p>
                <p className="text-xs text-ink-500">
                  {(() => {
                    const t = SECTION_TYPES.find((x) => x.value === s.type);
                    return t ? pick(t.label, t.labelEn) : "";
                  })()}{" "}
                  · {s.key}
                </p>
              </div>
              <StatusBadge
                tone={s.enabled ? "success" : "neutral"}
                label={s.enabled ? pick("দেখানো হচ্ছে", "Visible") : pick("লুকানো", "Hidden")}
              />
              <MoveButtons index={i} total={items.length} onMove={move} label={s.title} />
              <Button variant="ghost" size="sm" onClick={() => setDialog({ section: s, key: Date.now() })} aria-label={pick(`${s.title} সম্পাদনা`, `Edit ${s.title}`)}>
                <Pencil aria-hidden /> {pick("সম্পাদনা", "Edit")}
              </Button>
              <Button variant="ghost" size="sm" className="text-rose-700" onClick={() => setToDelete(s)} aria-label={pick(`${s.title} মুছুন`, `Delete ${s.title}`)}>
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      </QueryBoundary>
      {dialog ? (
        <SectionDialog
          key={dialog.key}
          section={dialog.section}
          onClose={(saved) => {
            setDialog(null);
            if (saved) list.reload();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={pick("সেকশনটি মুছবেন?", "Delete this section?")}
        description={
          toDelete ? pick(`“${toDelete.title}” হোমপেজ থেকে স্থায়ীভাবে মুছে যাবে।`, `“${toDelete.title}” will be removed from the home page permanently.`) : undefined
        }
        confirmLabel={pick("মুছে ফেলুন", "Delete")}
        onConfirm={async () => {
          if (!toDelete) return;
          await apiFetch(`/admin/content/home-sections/${toDelete.id}`, { method: "DELETE" });
          toast.success(pick("সেকশন মুছে ফেলা হয়েছে", "Section deleted"));
          list.reload();
        }}
      />
    </Card>
  );
}

export function ContentScreen() {
  const [tab, setTab] = useState("pages");
  const { pick } = useAdminI18n();
  return (
    <RequirePermission anyOf={["content:write"]}>
      <PageHeader
        title={pick("কনটেন্ট", "Content")}
        description={pick(
          "নীতিমালা ও তথ্য পেজ, হোমপেজের হিরো ব্যানার এবং সেকশন। সাইট-জুড়ে SEO ডিফল্ট সেটিংস পেজে।",
          "Policy and information pages, home page hero banners and sections. Site-wide SEO defaults are on the Settings page.",
        )}
      />
      <Tabs
        label={pick("কনটেন্টের ধরন", "Content type")}
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "pages", label: pick("পেজ ও নীতিমালা", "Pages & policies") },
          { id: "banners", label: pick("হিরো ব্যানার", "Hero banners") },
          { id: "sections", label: pick("হোম সেকশন", "Home sections") },
        ]}
      />
      <TabPanel id={tab}>{tab === "pages" ? <PagesTab /> : tab === "banners" ? <BannersTab /> : <SectionsTab />}</TabPanel>
    </RequirePermission>
  );
}
