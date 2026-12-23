"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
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
import { Card, CheckboxField, InlineError, PageHeader, QueryBoundary, SearchBox, StatusBadge, Table, Td, TextAreaField, TextField, Th, Toolbar } from "../ui";
import { slugify, SLUG_RE, type AdminBrand } from "./types";

function BrandDialog({ brand, onClose, onSaved }: { brand: AdminBrand | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(brand?.name ?? "");
  const [slug, setSlug] = useState(brand?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(brand));
  const [description, setDescription] = useState(brand?.description ?? "");
  const [logo, setLogo] = useState<string | null>(brand?.logo ?? null);
  const [isFeatured, setIsFeatured] = useState(brand?.isFeatured ?? false);
  const [isActive, setIsActive] = useState(brand?.isActive ?? true);
  const [local, setLocal] = useState<Record<string, string>>({});
  const m = useMutation();
  const errors = { ...m.fieldErrors, ...local };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v: Record<string, string> = {};
    if (!name.trim()) v.name = "নাম দিন।";
    if (!SLUG_RE.test(slug)) v.slug = "স্লাগে শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন চলবে।";
    setLocal(v);
    if (Object.keys(v).length) return;
    const payload = { name: name.trim(), slug, description: description.trim() || undefined, ...(logo && logo !== brand?.logo ? { logo } : {}), isFeatured, isActive };
    const ok = await m.run(
      () => (brand ? apiFetch(`/admin/brands/${brand.id}`, { method: "PATCH", json: payload }) : apiFetch("/admin/brands", { method: "POST", json: payload })),
      brand ? "ব্র্যান্ড হালনাগাদ হয়েছে" : "ব্র্যান্ড তৈরি হয়েছে",
    );
    if (ok !== undefined) {
      onSaved();
      onClose();
    }
  }

  return (
    <Dialog open onOpenChange={(o) => (!o && !m.pending ? onClose() : undefined)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{brand ? "ব্র্যান্ড সম্পাদনা" : "নতুন ব্র্যান্ড"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <TextField
            label="নাম"
            required
            value={name}
            maxLength={120}
            onChange={(e) => {
              setName(e.target.value);
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
            error={errors.name}
          />
          <TextField
            label="স্লাগ"
            required
            value={slug}
            maxLength={120}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
            error={errors.slug}
          />
          <TextAreaField label="বিবরণ" rows={3} value={description} maxLength={5000} onChange={(e) => setDescription(e.target.value)} error={errors.description} />
          <ImageUploadField label="লোগো" value={logo} onChange={setLogo} error={errors.logo} alt={name} hint={brand?.logo && !logo ? "লোগো সরালে বর্তমান লোগো অপরিবর্তিত থাকবে" : undefined} />
          <CheckboxField label="বিশেষ ব্র্যান্ড" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
          <CheckboxField label="সক্রিয়" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          <InlineError message={m.error} />
          <div className="flex justify-end gap-2">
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

function Brands() {
  const canWrite = useCan("categories:write");
  const list = useApiQuery<{ items: AdminBrand[] }>("/admin/brands");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<{ brand: AdminBrand | null } | null>(null);
  const [deleting, setDeleting] = useState<AdminBrand | null>(null);
  const items = (list.data?.items ?? []).filter((b) => !q.trim() || `${b.name} ${b.slug}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <PageHeader
        title="ব্র্যান্ড"
        description={list.data ? `মোট ${count(list.data.items.length)}টি` : undefined}
        actions={
          canWrite ? (
            <Button onClick={() => setEditing({ brand: null })}>
              <Plus aria-hidden /> নতুন ব্র্যান্ড
            </Button>
          ) : null
        }
      />
      <Card>
        <Toolbar>
          <SearchBox value={q} onChange={setQ} label="ব্র্যান্ড খুঁজুন" />
        </Toolbar>
        <QueryBoundary loading={list.loading} error={list.error} empty={list.data ? items.length === 0 : undefined} onRetry={list.reload} emptyTitle={q ? "কিছু পাওয়া যায়নি" : "এখনো কোনো ব্র্যান্ড নেই"}>
          <Table label="ব্র্যান্ডের তালিকা">
            <thead>
              <tr>
                <Th className="w-14">
                  <span className="sr-only">লোগো</span>
                </Th>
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
              {items.map((b) => (
                <tr key={b.id}>
                  <Td>
                    <div className="relative size-10 overflow-hidden rounded-md bg-ink-100">
                      {b.logo ? <Image src={b.logo} alt="" fill unoptimized sizes="40px" className="object-contain" /> : null}
                    </div>
                  </Td>
                  <Td className="font-medium">
                    {b.name}
                    {b.isFeatured ? <span className="ml-1 text-xs text-ink-500">· বিশেষ</span> : null}
                  </Td>
                  <Td className="text-ink-600">{b.slug}</Td>
                  <Td className="text-right tabular-nums">{count(b.productCount)}</Td>
                  <Td>{b.isActive ? <StatusBadge tone="success" label="সক্রিয়" /> : <StatusBadge label="নিষ্ক্রিয়" />}</Td>
                  <Td className="text-right whitespace-nowrap">
                    {canWrite ? (
                      <>
                        <Button size="icon-sm" variant="ghost" onClick={() => setEditing({ brand: b })} aria-label={`${b.name} সম্পাদনা`}>
                          <Pencil aria-hidden />
                        </Button>
                        <Button size="icon-sm" variant="ghost" onClick={() => setDeleting(b)} aria-label={`${b.name} মুছুন`}>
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
      {editing ? <BrandDialog key={editing.brand?.id ?? "new"} brand={editing.brand} onClose={() => setEditing(null)} onSaved={list.reload} /> : null}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => (!o ? setDeleting(null) : undefined)}
        title={`“${deleting?.name ?? ""}” মুছে ফেলবেন?`}
        description="এই ব্র্যান্ডের পণ্য থাকলে সার্ভার মুছতে দেবে না। এই কাজ ফেরত নেওয়া যাবে না।"
        confirmLabel="মুছে ফেলুন"
        onConfirm={async () => {
          if (!deleting) return;
          await apiFetch(`/admin/brands/${deleting.id}`, { method: "DELETE" });
          toast.success("ব্র্যান্ড মুছে ফেলা হয়েছে");
          list.reload();
        }}
      />
    </>
  );
}

export function BrandsScreen() {
  return (
    <RequirePermission anyOf={["products:read"]}>
      <Brands />
    </RequirePermission>
  );
}
