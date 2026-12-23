"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { count, dateTime, fromDhakaLocalInput, PAGE_STATUS, statusOf, toDhakaLocalInput } from "@/lib/admin/format";
import { apiFetch, useApiQuery, type Page } from "@/lib/admin/use-api";
import { useDebounced } from "@/lib/admin/use-debounced";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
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
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const res = await m.run(
      () =>
        page
          ? apiFetch<PageFull>(`/admin/content/pages/${page.id}`, { method: "PATCH", json: v })
          : apiFetch<PageFull>("/admin/content/pages", { method: "POST", json: v }),
      page ? "পেজ হালনাগাদ হয়েছে" : "পেজ তৈরি হয়েছে",
    );
    if (res) onClose(true);
  }

  return (
    <Card title={page ? "পেজ সম্পাদনা" : "নতুন পেজ"}>
      <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextField label="শিরোনাম" required value={v.title} onChange={set("title")} maxLength={160} error={m.fieldErrors.title} />
        <TextField
          label="স্লাগ (URL)"
          required
          value={v.slug}
          onChange={set("slug")}
          maxLength={80}
          hint="যেমন: return-policy (ছোট হাতের ইংরেজি, সংখ্যা ও হাইফেন)"
          error={m.fieldErrors.slug}
        />
        <TextAreaField
          label="বিষয়বস্তু"
          className="md:col-span-2"
          rows={14}
          value={v.body}
          onChange={set("body")}
          maxLength={50000}
          hint="সাধারণ লেখা বা Markdown। HTML কোড হিসেবে দেখানো হবে না।"
          error={m.fieldErrors.body}
        />
        <TextField label="SEO শিরোনাম" value={v.seoTitle} onChange={set("seoTitle")} maxLength={70} error={m.fieldErrors.seoTitle} />
        <TextField label="SEO বিবরণ" value={v.seoDescription} onChange={set("seoDescription")} maxLength={200} error={m.fieldErrors.seoDescription} />
        <SelectField
          label="অবস্থা"
          value={v.status}
          onChange={set("status")}
          options={[
            { value: "DRAFT", label: "খসড়া (প্রকাশিত নয়)" },
            { value: "PUBLISHED", label: "প্রকাশিত" },
          ]}
          error={m.fieldErrors.status}
        />
        <div className="md:col-span-2">
          <InlineError message={m.error} />
        </div>
        <div className="flex gap-2 md:col-span-2">
          <Button type="submit" disabled={m.pending} aria-busy={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            সংরক্ষণ করুন
          </Button>
          <Button type="button" variant="outline" onClick={() => onClose(false)} disabled={m.pending}>
            বাতিল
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

  async function openEditor(id: string) {
    setLoadingId(id);
    try {
      setEditing(await apiFetch<PageFull>(`/admin/content/pages/${id}`));
    } catch {
      toast.error("পেজটি খোলা যায়নি। আবার চেষ্টা করুন।");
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
          placeholder="শিরোনাম বা স্লাগ"
        />
        <FilterSelect
          label="অবস্থা"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPageNo(1);
          }}
          options={[{ value: "", label: "সব" }, { value: "PUBLISHED", label: "প্রকাশিত" }, { value: "DRAFT", label: "খসড়া" }]}
        />
        <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
          <Plus aria-hidden /> নতুন পেজ
        </Button>
      </Toolbar>
      <QueryBoundary
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        empty={list.data ? list.data.items.length === 0 : undefined}
        emptyTitle="কোনো পেজ নেই"
        emptyDescription="রিটার্ন নীতি, শর্তাবলি, গোপনীয়তা নীতির মতো পেজ এখানে তৈরি করুন।"
      >
        <Table label="পেজসমূহ">
          <thead>
            <tr>
              <Th>শিরোনাম</Th>
              <Th>স্লাগ</Th>
              <Th>অবস্থা</Th>
              <Th>হালনাগাদ</Th>
              <Th className="text-right">কাজ</Th>
            </tr>
          </thead>
          <tbody>
            {list.data?.items.map((p) => (
              <tr key={p.id}>
                <Td className="font-medium">{p.title}</Td>
                <Td className="font-mono text-xs">/{p.slug}</Td>
                <Td>
                  <StatusBadge {...statusOf(PAGE_STATUS, p.status)} />
                </Td>
                <Td className="whitespace-nowrap">{dateTime(p.updatedAt)}</Td>
                <Td className="text-right whitespace-nowrap">
                  <Button variant="ghost" size="sm" onClick={() => openEditor(p.id)} disabled={loadingId === p.id} aria-label={`${p.title} সম্পাদনা`}>
                    {loadingId === p.id ? <Loader2 className="animate-spin" aria-hidden /> : <Pencil aria-hidden />} সম্পাদনা
                  </Button>
                  <Button variant="ghost" size="sm" className="text-rose-700" onClick={() => setToDelete(p)} aria-label={`${p.title} মুছুন`}>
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
        title="পেজটি মুছবেন?"
        description={toDelete ? `“${toDelete.title}” স্থায়ীভাবে মুছে যাবে এবং /${toDelete.slug} লিংকটি আর কাজ করবে না।` : undefined}
        confirmLabel="মুছে ফেলুন"
        onConfirm={async () => {
          if (!toDelete) return;
          await apiFetch(`/admin/content/pages/${toDelete.id}`, { method: "DELETE" });
          toast.success("পেজ মুছে ফেলা হয়েছে");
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
  return (
    <span className="inline-flex">
      <Button variant="ghost" size="icon-sm" disabled={index === 0} onClick={() => onMove(index, index - 1)} aria-label={`${label} উপরে সরান`}>
        <ArrowUp aria-hidden />
      </Button>
      <Button variant="ghost" size="icon-sm" disabled={index === total - 1} onClick={() => onMove(index, index + 1)} aria-label={`${label} নিচে সরান`}>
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
      banner ? "ব্যানার হালনাগাদ হয়েছে" : "ব্যানার যোগ হয়েছে",
    );
    if (res !== undefined) onClose(true);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !m.pending && onClose(false)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{banner ? "ব্যানার সম্পাদনা" : "নতুন হিরো ব্যানার"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ImageUploadField
            label="ছবি (ডেস্কটপ)"
            required
            value={v.imageUrl}
            alt={v.altText}
            onChange={(url) => setV((s) => ({ ...s, imageUrl: url }))}
            error={m.fieldErrors.imageUrl}
            hint="প্রস্তাবিত অনুপাত ৩:১, সর্বোচ্চ ৫ MB"
          />
          <ImageUploadField
            label="ছবি (মোবাইল, ঐচ্ছিক)"
            value={v.mobileImageUrl}
            alt={v.altText}
            onChange={(url) => setV((s) => ({ ...s, mobileImageUrl: url }))}
            error={m.fieldErrors.mobileImageUrl}
          />
          <TextField label="শিরোনাম" required value={v.title} maxLength={120} onChange={(e) => setV((s) => ({ ...s, title: e.target.value }))} error={m.fieldErrors.title} />
          <TextField label="উপশিরোনাম" value={v.subtitle} maxLength={200} onChange={(e) => setV((s) => ({ ...s, subtitle: e.target.value }))} error={m.fieldErrors.subtitle} />
          <TextField
            label="ছবির বিকল্প লেখা"
            required
            value={v.altText}
            maxLength={200}
            hint="স্ক্রিন রিডারের জন্য ছবির বর্ণনা"
            onChange={(e) => setV((s) => ({ ...s, altText: e.target.value }))}
            error={m.fieldErrors.altText}
          />
          <TextField
            label="লিংক"
            value={v.linkUrl}
            maxLength={500}
            hint="যেমন: /category/electronics"
            onChange={(e) => setV((s) => ({ ...s, linkUrl: e.target.value }))}
            error={m.fieldErrors.linkUrl}
          />
          <TextField label="বাটনের লেখা" value={v.ctaLabel} maxLength={40} onChange={(e) => setV((s) => ({ ...s, ctaLabel: e.target.value }))} error={m.fieldErrors.ctaLabel} />
          <div className="flex items-end">
            <CheckboxField label="সক্রিয়" checked={v.active} onChange={(e) => setV((s) => ({ ...s, active: e.target.checked }))} />
          </div>
          <TextField
            label="শুরু (ঐচ্ছিক)"
            type="datetime-local"
            value={v.startsAt}
            onChange={(e) => setV((s) => ({ ...s, startsAt: e.target.value }))}
            error={m.fieldErrors.startsAt}
            hint="বাংলাদেশ সময়"
          />
          <TextField label="শেষ (ঐচ্ছিক)" type="datetime-local" value={v.endsAt} onChange={(e) => setV((s) => ({ ...s, endsAt: e.target.value }))} error={m.fieldErrors.endsAt} />
          <div className="sm:col-span-2">
            <InlineError message={m.error} />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onClose(false)} disabled={m.pending}>
              বাতিল
            </Button>
            <Button type="submit" disabled={m.pending} aria-busy={m.pending}>
              {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              সংরক্ষণ করুন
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

  async function move(from: number, to: number) {
    const ids = items.map((b) => b.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    setOrdering(true);
    try {
      await saveOrder("/admin/content/banners/order", ids);
      list.reload();
    } catch {
      toast.error("ক্রম পরিবর্তন করা যায়নি।");
    } finally {
      setOrdering(false);
    }
  }

  return (
    <Card>
      <Toolbar>
        <p className="text-sm text-ink-600">হোমপেজের বড় স্লাইডার ব্যানার। সক্রিয় ও সময়সীমার মধ্যে থাকা ব্যানারই দেখানো হয়।</p>
        <Button className="sm:ml-auto" onClick={() => setDialog({ banner: null, key: Date.now() })}>
          <Plus aria-hidden /> নতুন ব্যানার
        </Button>
      </Toolbar>
      <QueryBoundary loading={list.loading} error={list.error} onRetry={list.reload} empty={list.data ? items.length === 0 : undefined} emptyTitle="কোনো হিরো ব্যানার নেই">
        <ul className="divide-y divide-border" aria-busy={ordering}>
          {items.map((b, i) => (
            <li key={b.id} className="flex flex-wrap items-center gap-3 py-3">
              <Image src={b.imageUrl} alt="" width={112} height={56} unoptimized className="h-14 w-28 rounded-md border border-border object-cover" />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink-900">{b.title}</p>
                <p className="text-xs text-ink-500">
                  {b.linkUrl ?? "লিংক নেই"} · {b.startsAt || b.endsAt ? `${dateTime(b.startsAt)} – ${dateTime(b.endsAt)}` : "সবসময়"}
                </p>
              </div>
              <StatusBadge tone={b.active ? "success" : "neutral"} label={b.active ? "সক্রিয়" : "নিষ্ক্রিয়"} />
              <MoveButtons index={i} total={items.length} onMove={move} label={b.title} />
              <Button variant="ghost" size="sm" onClick={() => setDialog({ banner: b, key: Date.now() })} aria-label={`${b.title} সম্পাদনা`}>
                <Pencil aria-hidden /> সম্পাদনা
              </Button>
              <Button variant="ghost" size="sm" className="text-rose-700" onClick={() => setToDelete(b)} aria-label={`${b.title} মুছুন`}>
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
        title="ব্যানারটি মুছবেন?"
        description={toDelete ? `“${toDelete.title}” হোমপেজ থেকে সরিয়ে স্থায়ীভাবে মুছে যাবে।` : undefined}
        confirmLabel="মুছে ফেলুন"
        onConfirm={async () => {
          if (!toDelete) return;
          await apiFetch(`/admin/content/banners/${toDelete.id}`, { method: "DELETE" });
          toast.success("ব্যানার মুছে ফেলা হয়েছে");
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
  { value: "PRODUCT_LIST", label: "পণ্যের তালিকা" },
  { value: "CATEGORY_GRID", label: "ক্যাটাগরি গ্রিড" },
  { value: "RICH_TEXT", label: "লেখা" },
];
const SOURCES = [
  { value: "featured", label: "ফিচারড পণ্য" },
  { value: "new", label: "নতুন পণ্য" },
  { value: "bestseller", label: "বেস্টসেলার" },
  { value: "deals", label: "অফার / ছাড়" },
  { value: "category", label: "নির্দিষ্ট ক্যাটাগরি" },
  { value: "manual", label: "নির্বাচিত পণ্য (আইডি)" },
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
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  function config(): Record<string, unknown> {
    const limit = Number(v.limit);
    if (v.type === "RICH_TEXT") return { body: v.body };
    if (v.type === "CATEGORY_GRID") {
      const slugs = v.categorySlugs.split(",").map((s) => s.trim()).filter(Boolean);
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
      section ? "সেকশন হালনাগাদ হয়েছে" : "সেকশন যোগ হয়েছে",
    );
    if (res !== undefined) onClose(true);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !m.pending && onClose(false)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{section ? "সেকশন সম্পাদনা" : "নতুন হোম সেকশন"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="শিরোনাম" required value={v.title} maxLength={120} onChange={set("title")} error={m.fieldErrors.title} />
          <TextField label="কী" required value={v.key} maxLength={60} onChange={set("key")} hint="যেমন: new-arrivals" error={m.fieldErrors.key} />
          <TextField label="উপশিরোনাম" value={v.subtitle} maxLength={200} onChange={set("subtitle")} error={m.fieldErrors.subtitle} className="sm:col-span-2" />
          <SelectField label="ধরন" value={v.type} onChange={set("type")} options={SECTION_TYPES} error={m.fieldErrors.type} />
          {v.type !== "RICH_TEXT" ? (
            <TextField label="সর্বোচ্চ সংখ্যা" type="number" min={1} max={24} value={v.limit} onChange={set("limit")} />
          ) : (
            <span />
          )}
          {v.type === "PRODUCT_LIST" ? (
            <>
              <SelectField label="পণ্যের উৎস" value={v.source} onChange={set("source")} options={SOURCES} />
              {v.source === "category" ? <TextField label="ক্যাটাগরির স্লাগ" value={v.categorySlug} onChange={set("categorySlug")} /> : <span />}
              {v.source === "manual" ? (
                <TextAreaField
                  label="পণ্যের আইডি"
                  className="sm:col-span-2"
                  value={v.productIds}
                  onChange={set("productIds")}
                  hint="প্রতি লাইনে একটি পণ্যের আইডি (পণ্য পেজের URL থেকে)"
                />
              ) : null}
            </>
          ) : null}
          {v.type === "CATEGORY_GRID" ? (
            <TextField
              label="ক্যাটাগরির স্লাগ (ঐচ্ছিক)"
              className="sm:col-span-2"
              value={v.categorySlugs}
              onChange={set("categorySlugs")}
              hint="কমা দিয়ে আলাদা করুন; খালি রাখলে প্রধান ক্যাটাগরিগুলো দেখানো হবে"
            />
          ) : null}
          {v.type === "RICH_TEXT" ? <TextAreaField label="লেখা" className="sm:col-span-2" rows={6} maxLength={5000} value={v.body} onChange={set("body")} /> : null}
          {m.fieldErrors.config ? (
            <p className="text-xs text-rose-700 sm:col-span-2" role="alert">
              {m.fieldErrors.config}
            </p>
          ) : null}
          <div className="sm:col-span-2">
            <CheckboxField label="হোমপেজে দেখান" checked={v.enabled} onChange={(e) => setV((s) => ({ ...s, enabled: e.target.checked }))} />
          </div>
          <div className="sm:col-span-2">
            <InlineError message={m.error} />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onClose(false)} disabled={m.pending}>
              বাতিল
            </Button>
            <Button type="submit" disabled={m.pending} aria-busy={m.pending}>
              {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              সংরক্ষণ করুন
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

  async function move(from: number, to: number) {
    const ids = items.map((s) => s.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    try {
      await saveOrder("/admin/content/home-sections/order", ids);
      list.reload();
    } catch {
      toast.error("ক্রম পরিবর্তন করা যায়নি।");
    }
  }

  return (
    <Card>
      <Toolbar>
        <p className="text-sm text-ink-600">হোমপেজের সেকশনগুলো এই ক্রমে দেখানো হবে।</p>
        <Button className="sm:ml-auto" onClick={() => setDialog({ section: null, key: Date.now() })}>
          <Plus aria-hidden /> নতুন সেকশন
        </Button>
      </Toolbar>
      <QueryBoundary loading={list.loading} error={list.error} onRetry={list.reload} empty={list.data ? items.length === 0 : undefined} emptyTitle="কোনো হোম সেকশন নেই">
        <ul className="divide-y divide-border">
          {items.map((s, i) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="w-6 text-center text-sm text-ink-500 tabular-nums">{count(i + 1)}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink-900">{s.title}</p>
                <p className="text-xs text-ink-500">
                  {SECTION_TYPES.find((t) => t.value === s.type)?.label} · {s.key}
                </p>
              </div>
              <StatusBadge tone={s.enabled ? "success" : "neutral"} label={s.enabled ? "দেখানো হচ্ছে" : "লুকানো"} />
              <MoveButtons index={i} total={items.length} onMove={move} label={s.title} />
              <Button variant="ghost" size="sm" onClick={() => setDialog({ section: s, key: Date.now() })} aria-label={`${s.title} সম্পাদনা`}>
                <Pencil aria-hidden /> সম্পাদনা
              </Button>
              <Button variant="ghost" size="sm" className="text-rose-700" onClick={() => setToDelete(s)} aria-label={`${s.title} মুছুন`}>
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
        title="সেকশনটি মুছবেন?"
        description={toDelete ? `“${toDelete.title}” হোমপেজ থেকে স্থায়ীভাবে মুছে যাবে।` : undefined}
        confirmLabel="মুছে ফেলুন"
        onConfirm={async () => {
          if (!toDelete) return;
          await apiFetch(`/admin/content/home-sections/${toDelete.id}`, { method: "DELETE" });
          toast.success("সেকশন মুছে ফেলা হয়েছে");
          list.reload();
        }}
      />
    </Card>
  );
}

export function ContentScreen() {
  const [tab, setTab] = useState("pages");
  return (
    <RequirePermission anyOf={["content:write"]}>
      <PageHeader title="কনটেন্ট" description="নীতিমালা ও তথ্য পেজ, হোমপেজের হিরো ব্যানার এবং সেকশন। সাইট-জুড়ে SEO ডিফল্ট সেটিংস পেজে।" />
      <Tabs
        label="কনটেন্টের ধরন"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "pages", label: "পেজ ও নীতিমালা" },
          { id: "banners", label: "হিরো ব্যানার" },
          { id: "sections", label: "হোম সেকশন" },
        ]}
      />
      <TabPanel id={tab}>
        {tab === "pages" ? <PagesTab /> : tab === "banners" ? <BannersTab /> : <SectionsTab />}
      </TabPanel>
    </RequirePermission>
  );
}
