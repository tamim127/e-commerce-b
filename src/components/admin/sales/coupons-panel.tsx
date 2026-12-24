"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api/client";
import { count, dateTime, fromDhakaLocalInput, taka, toDhakaLocalInput } from "@/lib/admin/format";
import type { AdminCoupon, CouponType } from "@/lib/admin/sales-types";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import { useDebounced } from "@/lib/admin/use-debounced";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { ConfirmDialog } from "../confirm-dialog";
import { CheckboxField, FilterSelect, InlineError, Pagination, QueryBoundary, SearchBox, SelectField, StatusBadge, Table, Td, TextField, Th, Toolbar } from "../ui";

const TYPE_LABEL: Record<CouponType, string> = { PERCENT: "শতাংশ ছাড়", FIXED: "নির্দিষ্ট টাকা ছাড়", FREE_SHIPPING: "ফ্রি ডেলিভারি" };

function describeValue(c: AdminCoupon): string {
  if (c.type === "PERCENT") return `${count(c.value)}%${c.maxDiscount !== null ? ` (সর্বোচ্চ ${taka(c.maxDiscount)})` : ""}`;
  if (c.type === "FIXED") return taka(c.value);
  return "ফ্রি ডেলিভারি";
}

function couponState(c: AdminCoupon): { label: string; tone: "neutral" | "success" | "warning" | "danger" | "info" } {
  const now = Date.now();
  if (!c.isActive) return { label: "নিষ্ক্রিয়", tone: "neutral" };
  if (c.expiresAt && Date.parse(c.expiresAt) <= now) return { label: "মেয়াদোত্তীর্ণ", tone: "danger" };
  if (c.startsAt && Date.parse(c.startsAt) > now) return { label: "আসন্ন", tone: "info" };
  if (c.usageLimit !== null && c.usedCount >= c.usageLimit) return { label: "সীমা শেষ", tone: "warning" };
  return { label: "চালু", tone: "success" };
}

export function CouponsPanel() {
  const [q, setQ] = useState("");
  const [active, setActive] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<AdminCoupon | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminCoupon | null>(null);
  const debouncedQ = useDebounced(q);
  const { data, error, loading, reload } = useApiQuery<Page<AdminCoupon>>("/admin/coupons", { q: debouncedQ.trim(), isActive: active, page, pageSize: 20 });

  return (
    <>
      <Toolbar>
        <SearchBox
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="কুপন কোড"
          label="কুপন খুঁজুন"
        />
        <FilterSelect
          label="অবস্থা"
          value={active}
          onChange={(v) => {
            setActive(v);
            setPage(1);
          }}
          options={[
            { value: "", label: "সব" },
            { value: "true", label: "সক্রিয়" },
            { value: "false", label: "নিষ্ক্রিয়" },
          ]}
        />
        <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
          <Plus aria-hidden /> নতুন কুপন
        </Button>
      </Toolbar>
      <QueryBoundary
        loading={loading}
        error={error}
        empty={data ? data.items.length === 0 : undefined}
        onRetry={reload}
        emptyTitle={q || active ? "এই ফিল্টারে কোনো কুপন নেই" : "এখনো কোনো কুপন নেই"}
      >
        {data ? (
          <>
            <Table label="কুপনের তালিকা">
              <thead>
                <tr>
                  <Th>কোড</Th>
                  <Th>ছাড়</Th>
                  <Th>ন্যূনতম কেনা</Th>
                  <Th>ব্যবহার</Th>
                  <Th>মেয়াদ</Th>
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
                      <p className="font-mono font-medium">{c.code}</p>
                      {c.description ? <p className="text-xs text-ink-500">{c.description}</p> : null}
                      {c.firstOrderOnly ? <p className="text-xs text-brand-700">শুধু প্রথম অর্ডারে</p> : null}
                    </Td>
                    <Td>{describeValue(c)}</Td>
                    <Td className="tabular-nums">{c.minSubtotal > 0 ? taka(c.minSubtotal) : "—"}</Td>
                    <Td className="tabular-nums">
                      {count(c.usedCount)}
                      {c.usageLimit !== null ? ` / ${count(c.usageLimit)}` : ""}
                    </Td>
                    <Td className="text-xs whitespace-nowrap">
                      {c.startsAt ? dateTime(c.startsAt) : "এখন থেকে"} – {c.expiresAt ? dateTime(c.expiresAt) : "মেয়াদহীন"}
                    </Td>
                    <Td>
                      <StatusBadge {...couponState(c)} />
                    </Td>
                    <Td className="text-right whitespace-nowrap">
                      <Button variant="ghost" size="icon-sm" onClick={() => setEditing(c)} aria-label={`${c.code} সম্পাদনা`}>
                        <Pencil aria-hidden />
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => setDeleting(c)} aria-label={`${c.code} মুছুন`}>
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

      {editing ? (
        <CouponForm
          key={editing === "new" ? "new" : editing.id}
          coupon={editing === "new" ? null : editing}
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
        title="কুপন মুছবেন?"
        description={deleting ? `কুপন ${deleting.code} মুছে ফেলা হবে। আগে ব্যবহৃত হয়ে থাকলে সার্ভার এটি মুছতে না দিয়ে নিষ্ক্রিয় করার পরামর্শ দিতে পারে।` : undefined}
        confirmLabel="মুছুন"
        onConfirm={async () => {
          if (!deleting) return;
          await apiFetch(`/admin/coupons/${deleting.id}`, { method: "DELETE" });
          toast.success("কুপন মুছে ফেলা হয়েছে।");
          setDeleting(null);
          reload();
        }}
      />
    </>
  );
}

function numOrNull(v: string): number | null {
  const t = v.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

function CouponForm({ coupon, onClose, onSaved }: { coupon: AdminCoupon | null; onClose: () => void; onSaved: () => void }) {
  const [code, setCode] = useState(coupon?.code ?? "");
  const [type, setType] = useState<CouponType>(coupon?.type ?? "PERCENT");
  const [value, setValue] = useState(coupon && coupon.type !== "FREE_SHIPPING" ? String(coupon.value) : "");
  const [minSubtotal, setMinSubtotal] = useState(coupon && coupon.minSubtotal > 0 ? String(coupon.minSubtotal) : "");
  const [maxDiscount, setMaxDiscount] = useState(coupon?.maxDiscount != null ? String(coupon.maxDiscount) : "");
  const [description, setDescription] = useState(coupon?.description ?? "");
  const [startsAt, setStartsAt] = useState(toDhakaLocalInput(coupon?.startsAt));
  const [expiresAt, setExpiresAt] = useState(toDhakaLocalInput(coupon?.expiresAt));
  const [usageLimit, setUsageLimit] = useState(coupon?.usageLimit != null ? String(coupon.usageLimit) : "");
  const [perUserLimit, setPerUserLimit] = useState(coupon?.perUserLimit != null ? String(coupon.perUserLimit) : "");
  const [isActive, setIsActive] = useState(coupon?.isActive ?? true);
  const [firstOrderOnly, setFirstOrderOnly] = useState(coupon?.firstOrderOnly ?? false);
  const [local, setLocal] = useState<Record<string, string>>({});
  const m = useMutation();
  const errors = { ...m.fieldErrors, ...local };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!coupon && !/^[A-Za-z0-9_-]{3,40}$/.test(code.trim())) errs.code = "৩-৪০ অক্ষরের কোড দিন (ইংরেজি অক্ষর, সংখ্যা, - বা _)।";
    const v = numOrNull(value);
    if (type === "PERCENT" && (v === null || Number.isNaN(v) || v <= 0 || v > 100)) errs.value = "১ থেকে ১০০ এর মধ্যে শতাংশ দিন।";
    if (type === "FIXED" && (v === null || Number.isNaN(v) || v <= 0)) errs.value = "ছাড়ের টাকার পরিমাণ দিন।";
    const min = numOrNull(minSubtotal);
    if (Number.isNaN(min) || (min !== null && min < 0)) errs.minSubtotal = "সঠিক পরিমাণ দিন।";
    const maxD = numOrNull(maxDiscount);
    if (Number.isNaN(maxD) || (maxD !== null && maxD < 0)) errs.maxDiscount = "সঠিক পরিমাণ দিন।";
    const ul = numOrNull(usageLimit);
    if (Number.isNaN(ul) || (ul !== null && (!Number.isInteger(ul) || ul < 1))) errs.usageLimit = "১ বা তার বেশি পূর্ণসংখ্যা দিন।";
    const pul = numOrNull(perUserLimit);
    if (Number.isNaN(pul) || (pul !== null && (!Number.isInteger(pul) || pul < 1))) errs.perUserLimit = "১ বা তার বেশি পূর্ণসংখ্যা দিন।";
    const s = fromDhakaLocalInput(startsAt);
    const x = fromDhakaLocalInput(expiresAt);
    if (s && x && x <= s) errs.expiresAt = "মেয়াদ শেষের সময় শুরুর পরে হতে হবে।";
    setLocal(errs);
    if (Object.keys(errs).length) return;

    const body = {
      type,
      value: type === "FREE_SHIPPING" ? 0 : v,
      minSubtotal: min ?? 0,
      maxDiscount: type === "PERCENT" ? maxD : null,
      description: description.trim(),
      startsAt: s,
      expiresAt: x,
      usageLimit: ul,
      perUserLimit: pul,
      isActive,
      firstOrderOnly,
    };
    const saved = await m.run(
      () =>
        coupon
          ? apiFetch(`/admin/coupons/${coupon.id}`, { method: "PATCH", json: body })
          : apiFetch("/admin/coupons", { method: "POST", json: { ...body, code: code.trim().toUpperCase() } }),
      coupon ? "কুপন হালনাগাদ হয়েছে।" : "কুপন তৈরি হয়েছে।",
    );
    if (saved !== undefined) onSaved();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !m.pending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{coupon ? `কুপন ${coupon.code} সম্পাদনা` : "নতুন কুপন"}</DialogTitle>
        </DialogHeader>
        <form id="coupon-form" noValidate onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            label="কোড"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            disabled={Boolean(coupon)}
            hint={coupon ? "কোড পরিবর্তন করা যায় না।" : "যেমন: WINTER10"}
            error={errors.code}
            required
            autoCapitalize="characters"
          />
          <SelectField
            label="ধরন"
            value={type}
            onChange={(e) => setType(e.target.value as CouponType)}
            options={(Object.keys(TYPE_LABEL) as CouponType[]).map((t) => ({ value: t, label: TYPE_LABEL[t] }))}
            error={errors.type}
          />
          {type !== "FREE_SHIPPING" ? (
            <TextField label={type === "PERCENT" ? "ছাড় (%)" : "ছাড় (৳)"} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} error={errors.value} required />
          ) : null}
          {type === "PERCENT" ? (
            <TextField label="সর্বোচ্চ ছাড় (৳, ঐচ্ছিক)" inputMode="decimal" value={maxDiscount} onChange={(e) => setMaxDiscount(e.target.value)} error={errors.maxDiscount} />
          ) : null}
          <TextField label="ন্যূনতম কেনাকাটা (৳)" inputMode="decimal" value={minSubtotal} onChange={(e) => setMinSubtotal(e.target.value)} error={errors.minSubtotal} />
          <TextField label="মোট ব্যবহারের সীমা" inputMode="numeric" value={usageLimit} onChange={(e) => setUsageLimit(e.target.value)} error={errors.usageLimit} hint="ফাঁকা = সীমাহীন" />
          <TextField label="প্রতি গ্রাহকের সীমা" inputMode="numeric" value={perUserLimit} onChange={(e) => setPerUserLimit(e.target.value)} error={errors.perUserLimit} hint="ফাঁকা = সীমাহীন" />
          <TextField label="শুরু (বাংলাদেশ সময়)" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} error={errors.startsAt} />
          <TextField label="মেয়াদ শেষ (বাংলাদেশ সময়)" type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} error={errors.expiresAt} />
          <TextField className="sm:col-span-2" label="বিবরণ" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} error={errors.description} />
          <div className="sm:col-span-2 flex flex-col gap-3">
            <CheckboxField label="সক্রিয়" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            <CheckboxField
              label="শুধু প্রথম অর্ডারে প্রযোজ্য"
              hint="চালু থাকলে গ্রাহকের আগের কোনো অর্ডার থাকলে কুপন কাজ করবে না।"
              checked={firstOrderOnly}
              onChange={(e) => setFirstOrderOnly(e.target.checked)}
            />
          </div>
        </form>
        <InlineError message={m.error} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={m.pending}>
            বাতিল
          </Button>
          <Button type="submit" form="coupon-form" disabled={m.pending} aria-busy={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            সংরক্ষণ করুন
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
