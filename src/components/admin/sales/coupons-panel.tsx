"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api/client";
import { fromDhakaLocalInput, toDhakaLocalInput } from "@/lib/admin/format";
import type { AdminCoupon, CouponType } from "@/lib/admin/sales-types";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import { useDebounced } from "@/lib/admin/use-debounced";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { useAdminI18n } from "../admin-i18n";
import { ConfirmDialog } from "../confirm-dialog";
import { CheckboxField, FilterSelect, InlineError, Pagination, QueryBoundary, SearchBox, SelectField, StatusBadge, Table, Td, TextField, Th, Toolbar } from "../ui";

const TYPE_LABEL: Record<CouponType, { bn: string; en: string }> = {
  PERCENT: { bn: "শতাংশ ছাড়", en: "Percentage off" },
  FIXED: { bn: "নির্দিষ্ট টাকা ছাড়", en: "Fixed amount off" },
  FREE_SHIPPING: { bn: "ফ্রি ডেলিভারি", en: "Free delivery" },
};

function couponState(c: AdminCoupon): { label: string; labelEn: string; tone: "neutral" | "success" | "warning" | "danger" | "info" } {
  const now = Date.now();
  if (!c.isActive) return { label: "নিষ্ক্রিয়", labelEn: "Inactive", tone: "neutral" };
  if (c.expiresAt && Date.parse(c.expiresAt) <= now) return { label: "মেয়াদোত্তীর্ণ", labelEn: "Expired", tone: "danger" };
  if (c.startsAt && Date.parse(c.startsAt) > now) return { label: "আসন্ন", labelEn: "Upcoming", tone: "info" };
  if (c.usageLimit !== null && c.usedCount >= c.usageLimit) return { label: "সীমা শেষ", labelEn: "Limit reached", tone: "warning" };
  return { label: "চালু", labelEn: "Live", tone: "success" };
}

export function CouponsPanel() {
  const [q, setQ] = useState("");
  const [active, setActive] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<AdminCoupon | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminCoupon | null>(null);
  const debouncedQ = useDebounced(q);
  const { data, error, loading, reload } = useApiQuery<Page<AdminCoupon>>("/admin/coupons", { q: debouncedQ.trim(), isActive: active, page, pageSize: 20 });
  const { pick, count, taka, dateTime } = useAdminI18n();

  function describeValue(c: AdminCoupon): string {
    if (c.type === "PERCENT")
      return `${count(c.value)}%${c.maxDiscount !== null ? pick(` (সর্বোচ্চ ${taka(c.maxDiscount)})`, ` (max ${taka(c.maxDiscount)})`) : ""}`;
    if (c.type === "FIXED") return taka(c.value);
    return pick("ফ্রি ডেলিভারি", "Free delivery");
  }

  return (
    <>
      <Toolbar>
        <SearchBox
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder={pick("কুপন কোড", "Coupon code")}
          label={pick("কুপন খুঁজুন", "Search coupons")}
        />
        <FilterSelect
          label={pick("অবস্থা", "Status")}
          value={active}
          onChange={(v) => {
            setActive(v);
            setPage(1);
          }}
          options={[
            { value: "", label: pick("সব", "All") },
            { value: "true", label: pick("সক্রিয়", "Active") },
            { value: "false", label: pick("নিষ্ক্রিয়", "Inactive") },
          ]}
        />
        <Button className="sm:ml-auto" onClick={() => setEditing("new")}>
          <Plus aria-hidden /> {pick("নতুন কুপন", "New coupon")}
        </Button>
      </Toolbar>
      <QueryBoundary
        loading={loading}
        error={error}
        empty={data ? data.items.length === 0 : undefined}
        onRetry={reload}
        emptyTitle={q || active ? pick("এই ফিল্টারে কোনো কুপন নেই", "No coupons match this filter") : pick("এখনো কোনো কুপন নেই", "No coupons yet")}
      >
        {data ? (
          <>
            <Table label={pick("কুপনের তালিকা", "Coupons list")}>
              <thead>
                <tr>
                  <Th>{pick("কোড", "Code")}</Th>
                  <Th>{pick("ছাড়", "Discount")}</Th>
                  <Th>{pick("ন্যূনতম কেনা", "Minimum spend")}</Th>
                  <Th>{pick("ব্যবহার", "Usage")}</Th>
                  <Th>{pick("মেয়াদ", "Validity")}</Th>
                  <Th>{pick("অবস্থা", "Status")}</Th>
                  <Th>
                    <span className="sr-only">{pick("কাজ", "Action")}</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((c) => {
                  const s = couponState(c);
                  return (
                    <tr key={c.id}>
                      <Td>
                        <p className="font-mono font-medium">{c.code}</p>
                        {c.description ? <p className="text-xs text-ink-500">{c.description}</p> : null}
                        {c.firstOrderOnly ? <p className="text-xs text-brand-700">{pick("শুধু প্রথম অর্ডারে", "First order only")}</p> : null}
                      </Td>
                      <Td>{describeValue(c)}</Td>
                      <Td className="tabular-nums">{c.minSubtotal > 0 ? taka(c.minSubtotal) : "—"}</Td>
                      <Td className="tabular-nums">
                        {count(c.usedCount)}
                        {c.usageLimit !== null ? ` / ${count(c.usageLimit)}` : ""}
                      </Td>
                      <Td className="text-xs whitespace-nowrap">
                        {c.startsAt ? dateTime(c.startsAt) : pick("এখন থেকে", "From now")} –{" "}
                        {c.expiresAt ? dateTime(c.expiresAt) : pick("মেয়াদহীন", "No expiry")}
                      </Td>
                      <Td>
                        <StatusBadge label={pick(s.label, s.labelEn)} tone={s.tone} />
                      </Td>
                      <Td className="text-right whitespace-nowrap">
                        <Button variant="ghost" size="icon-sm" onClick={() => setEditing(c)} aria-label={pick(`${c.code} সম্পাদনা`, `Edit ${c.code}`)}>
                          <Pencil aria-hidden />
                        </Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => setDeleting(c)} aria-label={pick(`${c.code} মুছুন`, `Delete ${c.code}`)}>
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
        title={pick("কুপন মুছবেন?", "Delete this coupon?")}
        description={
          deleting
            ? pick(
                `কুপন ${deleting.code} মুছে ফেলা হবে। আগে ব্যবহৃত হয়ে থাকলে সার্ভার এটি মুছতে না দিয়ে নিষ্ক্রিয় করার পরামর্শ দিতে পারে।`,
                `Coupon ${deleting.code} will be deleted. If it was used before, the server may refuse and suggest deactivating it instead.`,
              )
            : undefined
        }
        confirmLabel={pick("মুছুন", "Delete")}
        onConfirm={async () => {
          if (!deleting) return;
          await apiFetch(`/admin/coupons/${deleting.id}`, { method: "DELETE" });
          toast.success(pick("কুপন মুছে ফেলা হয়েছে।", "Coupon deleted."));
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
  const { pick } = useAdminI18n();
  const errors = { ...m.fieldErrors, ...local };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!coupon && !/^[A-Za-z0-9_-]{3,40}$/.test(code.trim()))
      errs.code = pick("৩-৪০ অক্ষরের কোড দিন (ইংরেজি অক্ষর, সংখ্যা, - বা _)।", "Enter a 3–40 character code (English letters, digits, - or _).");
    const v = numOrNull(value);
    if (type === "PERCENT" && (v === null || Number.isNaN(v) || v <= 0 || v > 100)) errs.value = pick("১ থেকে ১০০ এর মধ্যে শতাংশ দিন।", "Enter a percentage from 1 to 100.");
    if (type === "FIXED" && (v === null || Number.isNaN(v) || v <= 0)) errs.value = pick("ছাড়ের টাকার পরিমাণ দিন।", "Enter the discount amount.");
    const min = numOrNull(minSubtotal);
    if (Number.isNaN(min) || (min !== null && min < 0)) errs.minSubtotal = pick("সঠিক পরিমাণ দিন।", "Enter a valid amount.");
    const maxD = numOrNull(maxDiscount);
    if (Number.isNaN(maxD) || (maxD !== null && maxD < 0)) errs.maxDiscount = pick("সঠিক পরিমাণ দিন।", "Enter a valid amount.");
    const ul = numOrNull(usageLimit);
    if (Number.isNaN(ul) || (ul !== null && (!Number.isInteger(ul) || ul < 1))) errs.usageLimit = pick("১ বা তার বেশি পূর্ণসংখ্যা দিন।", "Enter a whole number of 1 or more.");
    const pul = numOrNull(perUserLimit);
    if (Number.isNaN(pul) || (pul !== null && (!Number.isInteger(pul) || pul < 1))) errs.perUserLimit = pick("১ বা তার বেশি পূর্ণসংখ্যা দিন।", "Enter a whole number of 1 or more.");
    const s = fromDhakaLocalInput(startsAt);
    const x = fromDhakaLocalInput(expiresAt);
    if (s && x && x <= s) errs.expiresAt = pick("মেয়াদ শেষের সময় শুরুর পরে হতে হবে।", "The expiry must be after the start time.");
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
      coupon ? pick("কুপন হালনাগাদ হয়েছে।", "Coupon updated.") : pick("কুপন তৈরি হয়েছে।", "Coupon created."),
    );
    if (saved !== undefined) onSaved();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !m.pending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{coupon ? pick(`কুপন ${coupon.code} সম্পাদনা`, `Edit coupon ${coupon.code}`) : pick("নতুন কুপন", "New coupon")}</DialogTitle>
        </DialogHeader>
        <form id="coupon-form" noValidate onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            label={pick("কোড", "Code")}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            disabled={Boolean(coupon)}
            hint={coupon ? pick("কোড পরিবর্তন করা যায় না।", "The code cannot be changed.") : pick("যেমন: WINTER10", "e.g. WINTER10")}
            error={errors.code}
            required
            autoCapitalize="characters"
          />
          <SelectField
            label={pick("ধরন", "Type")}
            value={type}
            onChange={(e) => setType(e.target.value as CouponType)}
            options={(Object.keys(TYPE_LABEL) as CouponType[]).map((t) => ({ value: t, label: pick(TYPE_LABEL[t].bn, TYPE_LABEL[t].en) }))}
            error={errors.type}
          />
          {type !== "FREE_SHIPPING" ? (
            <TextField
              label={type === "PERCENT" ? pick("ছাড় (%)", "Discount (%)") : pick("ছাড় (৳)", "Discount (৳)")}
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              error={errors.value}
              required
            />
          ) : null}
          {type === "PERCENT" ? (
            <TextField
              label={pick("সর্বোচ্চ ছাড় (৳, ঐচ্ছিক)", "Maximum discount (৳, optional)")}
              inputMode="decimal"
              value={maxDiscount}
              onChange={(e) => setMaxDiscount(e.target.value)}
              error={errors.maxDiscount}
            />
          ) : null}
          <TextField
            label={pick("ন্যূনতম কেনাকাটা (৳)", "Minimum spend (৳)")}
            inputMode="decimal"
            value={minSubtotal}
            onChange={(e) => setMinSubtotal(e.target.value)}
            error={errors.minSubtotal}
          />
          <TextField
            label={pick("মোট ব্যবহারের সীমা", "Total usage limit")}
            inputMode="numeric"
            value={usageLimit}
            onChange={(e) => setUsageLimit(e.target.value)}
            error={errors.usageLimit}
            hint={pick("ফাঁকা = সীমাহীন", "Empty = unlimited")}
          />
          <TextField
            label={pick("প্রতি গ্রাহকের সীমা", "Limit per customer")}
            inputMode="numeric"
            value={perUserLimit}
            onChange={(e) => setPerUserLimit(e.target.value)}
            error={errors.perUserLimit}
            hint={pick("ফাঁকা = সীমাহীন", "Empty = unlimited")}
          />
          <TextField
            label={pick("শুরু (বাংলাদেশ সময়)", "Start (Bangladesh time)")}
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
            error={errors.startsAt}
          />
          <TextField
            label={pick("মেয়াদ শেষ (বাংলাদেশ সময়)", "Expires (Bangladesh time)")}
            type="datetime-local"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            error={errors.expiresAt}
          />
          <TextField
            className="sm:col-span-2"
            label={pick("বিবরণ", "Description")}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={300}
            error={errors.description}
          />
          <div className="sm:col-span-2 flex flex-col gap-3">
            <CheckboxField label={pick("সক্রিয়", "Active")} checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            <CheckboxField
              label={pick("শুধু প্রথম অর্ডারে প্রযোজ্য", "Applies to first order only")}
              hint={pick(
                "চালু থাকলে গ্রাহকের আগের কোনো অর্ডার থাকলে কুপন কাজ করবে না।",
                "When on, the coupon does not work for customers who have a previous order.",
              )}
              checked={firstOrderOnly}
              onChange={(e) => setFirstOrderOnly(e.target.checked)}
            />
          </div>
        </form>
        <InlineError message={m.error} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={m.pending}>
            {pick("বাতিল", "Cancel")}
          </Button>
          <Button type="submit" form="coupon-form" disabled={m.pending} aria-busy={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {pick("সংরক্ষণ করুন", "Save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
