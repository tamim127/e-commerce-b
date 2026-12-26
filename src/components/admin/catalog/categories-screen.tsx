"use client";

import { useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api/client";
import { useApiQuery } from "@/lib/admin/use-api";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { useAdminI18n } from "../admin-i18n";
import { useCan } from "../admin-context";
import { ConfirmDialog } from "../confirm-dialog";
import { ImageUploadField } from "../image-upload";
import { RequirePermission } from "../require-permission";
import { Card, CheckboxField, InlineError, PageHeader, QueryBoundary, SearchBox, SelectField, StatusBadge, Table, Td, TextAreaField, TextField, Th, Toolbar } from "../ui";
import { categoryOptions, slugify, SLUG_RE, type AdminCategory } from "./types";

interface CategoryDraft {
  name: string;
  nameEn: string;
  slug: string;
  parentId: string;
  description: string;
  image: string | null;
  order: string;
  isActive: boolean;
  filterableAttributes: string;
  seoTitle: string;
  seoDescription: string;
}

const toDraft = (c: AdminCategory | null): CategoryDraft => ({
  name: c?.name ?? "",
  nameEn: c?.nameEn ?? "",
  slug: c?.slug ?? "",
  parentId: c?.parentId ?? "",
  description: c?.description ?? "",
  image: c?.image ?? null,
  order: c ? String(c.order) : "0",
  isActive: c?.isActive ?? true,
  filterableAttributes: (c?.filterableAttributes ?? []).join(", "),
  seoTitle: c?.seoTitle ?? "",
  seoDescription: c?.seoDescription ?? "",
});

function CategoryDialog({
  category,
  all,
  open,
  onClose,
  onSaved,
}: {
  category: AdminCategory | null;
  all: AdminCategory[];
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [d, setD] = useState<CategoryDraft>(() => toDraft(category));
  const [slugTouched, setSlugTouched] = useState(Boolean(category));
  const [local, setLocal] = useState<Record<string, string>>({});
  const m = useMutation();
  const { pick } = useAdminI18n();
  const errors = { ...m.fieldErrors, ...local };
  const set = <K extends keyof CategoryDraft>(k: K, v: CategoryDraft[K]) => setD((x) => ({ ...x, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v: Record<string, string> = {};
    if (!d.name.trim()) v.name = pick("নাম দিন।", "Enter a name.");
    if (!SLUG_RE.test(d.slug)) v.slug = pick("স্লাগে শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন চলবে।", "The slug can only contain lowercase English letters, digits and hyphens.");
    if (!/^\d+$/.test(d.order.trim())) v.order = pick("পূর্ণসংখ্যা দিন।", "Enter a whole number.");
    setLocal(v);
    if (Object.keys(v).length) return;
    const payload = {
      name: d.name.trim(),
      nameEn: d.nameEn.trim() || undefined,
      slug: d.slug.trim(),
      parentId: d.parentId || null,
      description: d.description.trim() || undefined,
      // Only a changed image is sent: unchanged legacy paths (e.g. seeded /images/...) would fail the /media or https rule.
      ...(d.image && d.image !== category?.image ? { image: d.image } : {}),
      order: Number(d.order),
      isActive: d.isActive,
      filterableAttributes: d.filterableAttributes
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      seoTitle: d.seoTitle.trim() || undefined,
      seoDescription: d.seoDescription.trim() || undefined,
    };
    const ok = await m.run(
      () =>
        category
          ? apiFetch(`/admin/categories/${category.id}`, { method: "PATCH", json: payload })
          : apiFetch("/admin/categories", { method: "POST", json: payload }),
      category ? pick("ক্যাটাগরি হালনাগাদ হয়েছে", "Category updated") : pick("ক্যাটাগরি তৈরি হয়েছে", "Category created"),
    );
    if (ok !== undefined) {
      onSaved();
      onClose();
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (!o && !m.pending ? onClose() : undefined)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{category ? pick("ক্যাটাগরি সম্পাদনা", "Edit category") : pick("নতুন ক্যাটাগরি", "New category")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            label={pick("নাম (বাংলা)", "Name (Bengali)")}
            required
            value={d.name}
            maxLength={120}
            onChange={(e) => set("name", e.target.value)}
            error={errors.name}
          />
          <TextField
            label={pick("নাম (ইংরেজি)", "Name (English)")}
            value={d.nameEn}
            maxLength={120}
            onChange={(e) => {
              set("nameEn", e.target.value);
              if (!slugTouched) set("slug", slugify(e.target.value));
            }}
            error={errors.nameEn}
          />
          <TextField
            label={pick("স্লাগ", "Slug")}
            required
            value={d.slug}
            maxLength={120}
            onChange={(e) => {
              setSlugTouched(true);
              set("slug", e.target.value.toLowerCase());
            }}
            error={errors.slug}
            hint={d.slug ? `/category/${d.slug}` : undefined}
          />
          <SelectField
            label={pick("মূল ক্যাটাগরি", "Parent category")}
            value={d.parentId}
            onChange={(e) => set("parentId", e.target.value)}
            options={[
              { value: "", label: pick("— শীর্ষ স্তর —", "— Top level —") },
              ...categoryOptions(all, category?.id, pick(" (নিষ্ক্রিয়)", " (inactive)")),
            ]}
            error={errors.parentId}
          />
          <TextField
            label={pick("ক্রম", "Order")}
            inputMode="numeric"
            value={d.order}
            onChange={(e) => set("order", e.target.value)}
            error={errors.order}
            hint={pick("ছোট সংখ্যা আগে দেখাবে", "Lower numbers appear first")}
          />
          <TextField
            label={pick("ফিল্টার অ্যাট্রিবিউট", "Filter attributes")}
            value={d.filterableAttributes}
            onChange={(e) => set("filterableAttributes", e.target.value)}
            hint={pick("কী, কমা দিয়ে (যেমন fabric, size)", "Keys, separated by commas (e.g. fabric, size)")}
            error={errors.filterableAttributes}
          />
          <TextAreaField
            label={pick("বিবরণ", "Description")}
            className="sm:col-span-2"
            rows={3}
            value={d.description}
            maxLength={5000}
            onChange={(e) => set("description", e.target.value)}
            error={errors.description}
          />
          <div className="sm:col-span-2">
            <ImageUploadField
              label={pick("ছবি", "Image")}
              value={d.image}
              onChange={(url) => set("image", url)}
              error={errors.image}
              alt={d.name}
              hint={category?.image && !d.image ? pick("ছবি সরালে বর্তমান ছবি অপরিবর্তিত থাকবে", "Removing the image keeps the current one unchanged") : undefined}
            />
          </div>
          <TextField label={pick("SEO শিরোনাম", "SEO title")} value={d.seoTitle} maxLength={160} onChange={(e) => set("seoTitle", e.target.value)} error={errors.seoTitle} />
          <TextField
            label={pick("SEO বিবরণ", "SEO description")}
            value={d.seoDescription}
            maxLength={320}
            onChange={(e) => set("seoDescription", e.target.value)}
            error={errors.seoDescription}
          />
          <CheckboxField
            label={pick("সক্রিয় (স্টোরে দেখাবে)", "Active (shown on the store)")}
            checked={d.isActive}
            onChange={(e) => set("isActive", e.target.checked)}
          />
          <div className="sm:col-span-2">
            <InlineError message={m.error} />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={m.pending}>
              {pick("বাতিল", "Cancel")}
            </Button>
            <Button type="submit" disabled={m.pending} aria-busy={m.pending}>
              {pick("সংরক্ষণ করুন", "Save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Categories() {
  const canWrite = useCan("categories:write");
  const list = useApiQuery<{ items: AdminCategory[] }>("/admin/categories");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<{ category: AdminCategory | null } | null>(null);
  const [deleting, setDeleting] = useState<AdminCategory | null>(null);
  const { pick, count } = useAdminI18n();

  const all = list.data?.items ?? [];
  const byId = new Map(all.map((c) => [c.id, c]));
  const ordered = categoryOptions(all, undefined, pick(" (নিষ্ক্রিয়)", " (inactive)"))
    .map((o) => ({ ...o, c: byId.get(o.value)! }))
    .filter((o) => !q.trim() || `${o.c.name} ${o.c.nameEn ?? ""} ${o.c.slug}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <PageHeader
        title={pick("ক্যাটাগরি", "Categories")}
        description={list.data ? pick(`মোট ${count(all.length)}টি`, `${count(all.length)} total`) : undefined}
        actions={
          canWrite ? (
            <Button onClick={() => setEditing({ category: null })}>
              <Plus aria-hidden /> {pick("নতুন ক্যাটাগরি", "New category")}
            </Button>
          ) : null
        }
      />
      <Card>
        <Toolbar>
          <SearchBox value={q} onChange={setQ} label={pick("ক্যাটাগরি খুঁজুন", "Search categories")} />
        </Toolbar>
        <QueryBoundary
          loading={list.loading}
          error={list.error}
          empty={list.data ? ordered.length === 0 : undefined}
          onRetry={list.reload}
          emptyTitle={q ? pick("কিছু পাওয়া যায়নি", "No results found") : pick("এখনো কোনো ক্যাটাগরি নেই", "No categories yet")}
        >
          <Table label={pick("ক্যাটাগরির তালিকা", "Categories list")}>
            <thead>
              <tr>
                <Th>{pick("নাম", "Name")}</Th>
                <Th>{pick("স্লাগ", "Slug")}</Th>
                <Th className="text-right">{pick("পণ্য", "Products")}</Th>
                <Th>{pick("অবস্থা", "Status")}</Th>
                <Th>
                  <span className="sr-only">{pick("কাজ", "Action")}</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {ordered.map(({ c, depth }) => (
                <tr key={c.id}>
                  <Td>
                    <span style={{ paddingLeft: `${depth * 1.25}rem` }} className="font-medium">
                      {depth > 0 ? "↳ " : ""}
                      {c.name}
                    </span>
                  </Td>
                  <Td className="text-ink-600">{c.slug}</Td>
                  <Td className="text-right tabular-nums">{count(c.productCount)}</Td>
                  <Td>
                    {c.isActive ? (
                      <StatusBadge tone="success" label={pick("সক্রিয়", "Active")} />
                    ) : (
                      <StatusBadge label={pick("নিষ্ক্রিয়", "Inactive")} />
                    )}
                  </Td>
                  <Td className="text-right whitespace-nowrap">
                    {canWrite ? (
                      <>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => setEditing({ category: c })}
                          aria-label={pick(`${c.name} সম্পাদনা`, `Edit ${c.name}`)}
                        >
                          <Pencil aria-hidden />
                        </Button>
                        <Button size="icon-sm" variant="ghost" onClick={() => setDeleting(c)} aria-label={pick(`${c.name} মুছুন`, `Delete ${c.name}`)}>
                          <Trash2 aria-hidden />
                        </Button>
                      </>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </QueryBoundary>
      </Card>

      {editing ? (
        <CategoryDialog
          key={editing.category?.id ?? "new"}
          category={editing.category}
          all={all}
          open
          onClose={() => setEditing(null)}
          onSaved={list.reload}
        />
      ) : null}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => (!o ? setDeleting(null) : undefined)}
        title={pick(`“${deleting?.name ?? ""}” মুছে ফেলবেন?`, `Delete “${deleting?.name ?? ""}”?`)}
        description={pick(
          "উপ-ক্যাটাগরি বা পণ্য থাকলে মোছা যাবে না; আগে সেগুলো সরান। এই কাজ ফেরত নেওয়া যাবে না।",
          "A category with subcategories or products cannot be deleted; move them first. This cannot be undone.",
        )}
        confirmLabel={pick("মুছে ফেলুন", "Delete")}
        onConfirm={async () => {
          if (!deleting) return;
          await apiFetch(`/admin/categories/${deleting.id}`, { method: "DELETE" });
          toast.success(pick("ক্যাটাগরি মুছে ফেলা হয়েছে", "Category deleted"));
          list.reload();
        }}
      />
    </>
  );
}

export function CategoriesScreen() {
  return (
    <RequirePermission anyOf={["products:read"]}>
      <Categories />
    </RequirePermission>
  );
}
