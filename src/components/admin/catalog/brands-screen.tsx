"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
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
  const { pick } = useAdminI18n();
  const errors = { ...m.fieldErrors, ...local };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v: Record<string, string> = {};
    if (!name.trim()) v.name = pick("নাম দিন।", "Enter a name.");
    if (!SLUG_RE.test(slug)) v.slug = pick("স্লাগে শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন চলবে।", "The slug can only contain lowercase English letters, digits and hyphens.");
    setLocal(v);
    if (Object.keys(v).length) return;
    const payload = { name: name.trim(), slug, description: description.trim() || undefined, ...(logo && logo !== brand?.logo ? { logo } : {}), isFeatured, isActive };
    const ok = await m.run(
      () => (brand ? apiFetch(`/admin/brands/${brand.id}`, { method: "PATCH", json: payload }) : apiFetch("/admin/brands", { method: "POST", json: payload })),
      brand ? pick("ব্র্যান্ড হালনাগাদ হয়েছে", "Brand updated") : pick("ব্র্যান্ড তৈরি হয়েছে", "Brand created"),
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
          <DialogTitle>{brand ? pick("ব্র্যান্ড সম্পাদনা", "Edit brand") : pick("নতুন ব্র্যান্ড", "New brand")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <TextField
            label={pick("নাম", "Name")}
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
            label={pick("স্লাগ", "Slug")}
            required
            value={slug}
            maxLength={120}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
            error={errors.slug}
          />
          <TextAreaField
            label={pick("বিবরণ", "Description")}
            rows={3}
            value={description}
            maxLength={5000}
            onChange={(e) => setDescription(e.target.value)}
            error={errors.description}
          />
          <ImageUploadField
            label={pick("লোগো", "Logo")}
            value={logo}
            onChange={setLogo}
            error={errors.logo}
            alt={name}
            hint={brand?.logo && !logo ? pick("লোগো সরালে বর্তমান লোগো অপরিবর্তিত থাকবে", "Removing the logo keeps the current one unchanged") : undefined}
          />
          <CheckboxField label={pick("বিশেষ ব্র্যান্ড", "Featured brand")} checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
          <CheckboxField label={pick("সক্রিয়", "Active")} checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          <InlineError message={m.error} />
          <div className="flex justify-end gap-2">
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

function Brands() {
  const canWrite = useCan("categories:write");
  const list = useApiQuery<{ items: AdminBrand[] }>("/admin/brands");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<{ brand: AdminBrand | null } | null>(null);
  const [deleting, setDeleting] = useState<AdminBrand | null>(null);
  const { pick, count } = useAdminI18n();
  const items = (list.data?.items ?? []).filter((b) => !q.trim() || `${b.name} ${b.slug}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <PageHeader
        title={pick("ব্র্যান্ড", "Brands")}
        description={list.data ? pick(`মোট ${count(list.data.items.length)}টি`, `${count(list.data.items.length)} total`) : undefined}
        actions={
          canWrite ? (
            <Button onClick={() => setEditing({ brand: null })}>
              <Plus aria-hidden /> {pick("নতুন ব্র্যান্ড", "New brand")}
            </Button>
          ) : null
        }
      />
      <Card>
        <Toolbar>
          <SearchBox value={q} onChange={setQ} label={pick("ব্র্যান্ড খুঁজুন", "Search brands")} />
        </Toolbar>
        <QueryBoundary
          loading={list.loading}
          error={list.error}
          empty={list.data ? items.length === 0 : undefined}
          onRetry={list.reload}
          emptyTitle={q ? pick("কিছু পাওয়া যায়নি", "No results found") : pick("এখনো কোনো ব্র্যান্ড নেই", "No brands yet")}
        >
          <Table label={pick("ব্র্যান্ডের তালিকা", "Brands list")}>
            <thead>
              <tr>
                <Th className="w-14">
                  <span className="sr-only">{pick("লোগো", "Logo")}</span>
                </Th>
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
              {items.map((b) => (
                <tr key={b.id}>
                  <Td>
                    <div className="relative size-10 overflow-hidden rounded-md bg-ink-100">
                      {b.logo ? <Image src={b.logo} alt="" fill unoptimized sizes="40px" className="object-contain" /> : null}
                    </div>
                  </Td>
                  <Td className="font-medium">
                    {b.name}
                    {b.isFeatured ? <span className="ml-1 text-xs text-ink-500">{pick("· বিশেষ", "· Featured")}</span> : null}
                  </Td>
                  <Td className="text-ink-600">{b.slug}</Td>
                  <Td className="text-right tabular-nums">{count(b.productCount)}</Td>
                  <Td>
                    {b.isActive ? (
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
                          onClick={() => setEditing({ brand: b })}
                          aria-label={pick(`${b.name} সম্পাদনা`, `Edit ${b.name}`)}
                        >
                          <Pencil aria-hidden />
                        </Button>
                        <Button size="icon-sm" variant="ghost" onClick={() => setDeleting(b)} aria-label={pick(`${b.name} মুছুন`, `Delete ${b.name}`)}>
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
        title={pick(`“${deleting?.name ?? ""}” মুছে ফেলবেন?`, `Delete “${deleting?.name ?? ""}”?`)}
        description={pick(
          "এই ব্র্যান্ডের পণ্য থাকলে সার্ভার মুছতে দেবে না। এই কাজ ফেরত নেওয়া যাবে না।",
          "The server will not delete a brand that still has products. This cannot be undone.",
        )}
        confirmLabel={pick("মুছে ফেলুন", "Delete")}
        onConfirm={async () => {
          if (!deleting) return;
          await apiFetch(`/admin/brands/${deleting.id}`, { method: "DELETE" });
          toast.success(pick("ব্র্যান্ড মুছে ফেলা হয়েছে", "Brand deleted"));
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
