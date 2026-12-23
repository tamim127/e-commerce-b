"use client";

import { useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api/client";
import { count } from "@/lib/admin/format";
import { useApiQuery } from "@/lib/admin/use-api";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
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

function CategoryDialog({ category, all, open, onClose, onSaved }: { category: AdminCategory | null; all: AdminCategory[]; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<CategoryDraft>(() => toDraft(category));
  const [slugTouched, setSlugTouched] = useState(Boolean(category));
  const [local, setLocal] = useState<Record<string, string>>({});
  const m = useMutation();
  const errors = { ...m.fieldErrors, ...local };
  const set = <K extends keyof CategoryDraft>(k: K, v: CategoryDraft[K]) => setD((x) => ({ ...x, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v: Record<string, string> = {};
    if (!d.name.trim()) v.name = "নাম দিন।";
    if (!SLUG_RE.test(d.slug)) v.slug = "স্লাগে শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন চলবে।";
    if (!/^\d+$/.test(d.order.trim())) v.order = "পূর্ণসংখ্যা দিন।";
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
      () => (category ? apiFetch(`/admin/categories/${category.id}`, { method: "PATCH", json: payload }) : apiFetch("/admin/categories", { method: "POST", json: payload })),
      category ? "ক্যাটাগরি হালনাগাদ হয়েছে" : "ক্যাটাগরি তৈরি হয়েছে",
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
          <DialogTitle>{category ? "ক্যাটাগরি সম্পাদনা" : "নতুন ক্যাটাগরি"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="নাম (বাংলা)" required value={d.name} maxLength={120} onChange={(e) => set("name", e.target.value)} error={errors.name} />
          <TextField
            label="নাম (ইংরেজি)"
            value={d.nameEn}
            maxLength={120}
            onChange={(e) => {
              set("nameEn", e.target.value);
              if (!slugTouched) set("slug", slugify(e.target.value));
            }}
            error={errors.nameEn}
          />
          <TextField
            label="স্লাগ"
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
            label="মূল ক্যাটাগরি"
            value={d.parentId}
            onChange={(e) => set("parentId", e.target.value)}
            options={[{ value: "", label: "— শীর্ষ স্তর —" }, ...categoryOptions(all, category?.id)]}
            error={errors.parentId}
          />
          <TextField label="ক্রম" inputMode="numeric" value={d.order} onChange={(e) => set("order", e.target.value)} error={errors.order} hint="ছোট সংখ্যা আগে দেখাবে" />
          <TextField label="ফিল্টার অ্যাট্রিবিউট" value={d.filterableAttributes} onChange={(e) => set("filterableAttributes", e.target.value)} hint="কী, কমা দিয়ে (যেমন fabric, size)" error={errors.filterableAttributes} />
          <TextAreaField label="বিবরণ" className="sm:col-span-2" rows={3} value={d.description} maxLength={5000} onChange={(e) => set("description", e.target.value)} error={errors.description} />
          <div className="sm:col-span-2">
            <ImageUploadField label="ছবি" value={d.image} onChange={(url) => set("image", url)} error={errors.image} alt={d.name} hint={category?.image && !d.image ? "ছবি সরালে বর্তমান ছবি অপরিবর্তিত থাকবে" : undefined} />
          </div>
          <TextField label="SEO শিরোনাম" value={d.seoTitle} maxLength={160} onChange={(e) => set("seoTitle", e.target.value)} error={errors.seoTitle} />
          <TextField label="SEO বিবরণ" value={d.seoDescription} maxLength={320} onChange={(e) => set("seoDescription", e.target.value)} error={errors.seoDescription} />
          <CheckboxField label="সক্রিয় (স্টোরে দেখাবে)" checked={d.isActive} onChange={(e) => set("isActive", e.target.checked)} />
          <div className="sm:col-span-2">
            <InlineError message={m.error} />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={m.pending}>
              বাতিল
            </Button>
            <Button type="submit" disabled={m.pending} aria-busy={m.pending}>
              সংরক্ষণ করুন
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

  const all = list.data?.items ?? [];
  const byId = new Map(all.map((c) => [c.id, c]));
  const ordered = categoryOptions(all)
    .map((o) => ({ ...o, c: byId.get(o.value)! }))
    .filter((o) => !q.trim() || `${o.c.name} ${o.c.nameEn ?? ""} ${o.c.slug}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <PageHeader
        title="ক্যাটাগরি"
        description={list.data ? `মোট ${count(all.length)}টি` : undefined}
        actions={
          canWrite ? (
            <Button onClick={() => setEditing({ category: null })}>
              <Plus aria-hidden /> নতুন ক্যাটাগরি
            </Button>
          ) : null
        }
      />
      <Card>
        <Toolbar>
          <SearchBox value={q} onChange={setQ} label="ক্যাটাগরি খুঁজুন" />
        </Toolbar>
        <QueryBoundary loading={list.loading} error={list.error} empty={list.data ? ordered.length === 0 : undefined} onRetry={list.reload} emptyTitle={q ? "কিছু পাওয়া যায়নি" : "এখনো কোনো ক্যাটাগরি নেই"}>
          <Table label="ক্যাটাগরির তালিকা">
            <thead>
              <tr>
                <Th>নাম</Th>
                <Th>স্লাগ</Th>
                <Th className="text-right">পণ্য</Th>
                <Th>অবস্থা</Th>
                <Th>
                  <span className="sr-only">কাজ</span>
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
                  <Td>{c.isActive ? <StatusBadge tone="success" label="সক্রিয়" /> : <StatusBadge label="নিষ্ক্রিয়" />}</Td>
                  <Td className="text-right whitespace-nowrap">
                    {canWrite ? (
                      <>
                        <Button size="icon-sm" variant="ghost" onClick={() => setEditing({ category: c })} aria-label={`${c.name} সম্পাদনা`}>
                          <Pencil aria-hidden />
                        </Button>
                        <Button size="icon-sm" variant="ghost" onClick={() => setDeleting(c)} aria-label={`${c.name} মুছুন`}>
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

      {editing ? <CategoryDialog key={editing.category?.id ?? "new"} category={editing.category} all={all} open onClose={() => setEditing(null)} onSaved={list.reload} /> : null}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => (!o ? setDeleting(null) : undefined)}
        title={`“${deleting?.name ?? ""}” মুছে ফেলবেন?`}
        description="উপ-ক্যাটাগরি বা পণ্য থাকলে মোছা যাবে না; আগে সেগুলো সরান। এই কাজ ফেরত নেওয়া যাবে না।"
        confirmLabel="মুছে ফেলুন"
        onConfirm={async () => {
          if (!deleting) return;
          await apiFetch(`/admin/categories/${deleting.id}`, { method: "DELETE" });
          toast.success("ক্যাটাগরি মুছে ফেলা হয়েছে");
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
