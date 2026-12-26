"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api/client";
import { INVENTORY_REASON } from "@/lib/admin/format";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import { useMutation } from "@/lib/admin/use-mutation";
import { cn } from "@/lib/utils";
import { useAdminI18n } from "../admin-i18n";
import { useCan } from "../admin-context";
import { RequirePermission } from "../require-permission";
import { Card, FilterSelect, InlineError, PageHeader, Pagination, QueryBoundary, SearchBox, SelectField, StatusBadge, Table, Td, TextAreaField, TextField, Th, Toolbar } from "../ui";
import type { InventoryMovement, InventoryRow } from "./types";
import { useDebounced } from "@/lib/admin/use-debounced";
import { StockAlertsTab } from "./stock-alerts-tab";

const ADJUST_REASONS = ["RESTOCK", "ADJUSTMENT", "DAMAGE", "RETURN"] as const;

function AdjustDialog({ row, onClose, onDone }: { row: InventoryRow; onClose: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<"delta" | "setTo">("delta");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState<(typeof ADJUST_REASONS)[number]>("RESTOCK");
  const [note, setNote] = useState("");
  const [local, setLocal] = useState<Record<string, string>>({});
  const m = useMutation();
  const { pick, tx, count } = useAdminI18n();
  const errors = { ...m.fieldErrors, ...local };

  const n = Number(amount);
  const preview = amount.trim() && Number.isInteger(n) ? (mode === "delta" ? row.stock + n : n) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v: Record<string, string> = {};
    if (mode === "delta" && (!/^-?\d+$/.test(amount.trim()) || n === 0))
      v.delta = pick("শূন্য ছাড়া পূর্ণসংখ্যা দিন (কমাতে মাইনাস চিহ্ন)।", "Enter a whole number other than zero (use a minus sign to subtract).");
    if (mode === "setTo" && !/^\d+$/.test(amount.trim())) v.setTo = pick("০ বা তার বেশি পূর্ণসংখ্যা দিন।", "Enter a whole number of 0 or more.");
    if (preview !== null && preview < 0) v[mode] = pick("স্টক শূন্যের নিচে নামবে না।", "Stock cannot go below zero.");
    setLocal(v);
    if (Object.keys(v).length) return;
    const ok = await m.run(
      () =>
        apiFetch("/admin/inventory/adjust", {
          method: "POST",
          json: {
            productId: row.productId,
            ...(row.variantId ? { variantId: row.variantId } : {}),
            [mode]: n,
            reason,
            ...(note.trim() ? { note: note.trim() } : {}),
          },
        }),
      pick("স্টক হালনাগাদ হয়েছে", "Stock updated"),
    );
    if (ok !== undefined) {
      onDone();
      onClose();
    }
  }

  const amountError = errors[mode] ?? errors.delta;
  return (
    <Dialog open onOpenChange={(o) => (!o && !m.pending ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{pick("স্টক সমন্বয়", "Stock adjustment")}</DialogTitle>
          <DialogDescription>
            {row.name}
            {row.label ? ` · ${row.label}` : ""} — {pick(`বর্তমান স্টক ${count(row.stock)}`, `Current stock ${count(row.stock)}`)}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <fieldset className="flex gap-4 text-sm">
            <legend className="mb-1 text-sm font-medium text-ink-800">{pick("পদ্ধতি", "Method")}</legend>
            <label className="flex items-center gap-1.5">
              <input type="radio" name="mode" className="accent-brand-600" checked={mode === "delta"} onChange={() => setMode("delta")} />{" "}
              {pick("যোগ/বিয়োগ", "Add / subtract")}
            </label>
            <label className="flex items-center gap-1.5">
              <input type="radio" name="mode" className="accent-brand-600" checked={mode === "setTo"} onChange={() => setMode("setTo")} />{" "}
              {pick("গণনা করে নির্দিষ্ট সংখ্যা", "Set to a specific count")}
            </label>
          </fieldset>
          <TextField
            label={mode === "delta" ? pick("পরিমাণ (যেমন 10 বা -2)", "Amount (e.g. 10 or -2)") : pick("নতুন স্টক", "New stock")}
            inputMode="numeric"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            error={amountError}
            hint={preview !== null ? pick(`সমন্বয়ের পর স্টক হবে ${count(preview)}`, `Stock after adjustment: ${count(preview)}`) : undefined}
          />
          <SelectField
            label={pick("কারণ", "Reason")}
            value={reason}
            onChange={(e) => setReason(e.target.value as (typeof ADJUST_REASONS)[number])}
            options={ADJUST_REASONS.map((r) => ({ value: r, label: tx(INVENTORY_REASON[r]) }))}
            error={errors.reason}
          />
          <TextAreaField label={pick("নোট", "Note")} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} error={errors.note} />
          {errors.variantId ? <InlineError message={errors.variantId} /> : null}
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

function StockTab() {
  const canWrite = useCan("inventory:write");
  const [q, setQ] = useState("");
  const [onlyLow, setOnlyLow] = useState("all");
  const [page, setPage] = useState(1);
  const [adjusting, setAdjusting] = useState<InventoryRow | null>(null);
  const debouncedQ = useDebounced(q);
  const list = useApiQuery<Page<InventoryRow>>("/admin/inventory", {
    q: debouncedQ.trim() || undefined,
    lowStock: onlyLow === "low" ? true : undefined,
    page,
    pageSize: 25,
  });
  const data = list.data;
  const { pick, count } = useAdminI18n();

  return (
    <>
      <Toolbar>
        <SearchBox
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder={pick("নাম বা SKU দিয়ে খুঁজুন", "Search by name or SKU")}
          label={pick("স্টক খুঁজুন", "Search stock")}
        />
        <FilterSelect
          label={pick("দেখান", "Show")}
          value={onlyLow}
          onChange={(v) => {
            setOnlyLow(v);
            setPage(1);
          }}
          options={[
            { value: "all", label: pick("সব", "All") },
            { value: "low", label: pick("শুধু কম স্টক", "Low stock only") },
          ]}
        />
      </Toolbar>
      <QueryBoundary
        loading={list.loading}
        error={list.error}
        empty={data ? data.items.length === 0 : undefined}
        onRetry={list.reload}
        emptyTitle={onlyLow === "low" ? pick("কম স্টকের কোনো পণ্য নেই", "No low-stock products") : pick("কিছু পাওয়া যায়নি", "No results found")}
      >
        {data ? (
          <>
            <Table label={pick("স্টকের তালিকা", "Stock list")}>
              <thead>
                <tr>
                  <Th>{pick("পণ্য", "Product")}</Th>
                  <Th>SKU</Th>
                  <Th className="text-right">{pick("স্টক", "Stock")}</Th>
                  <Th className="text-right">{pick("সীমা", "Limit")}</Th>
                  <Th>
                    <span className="sr-only">{pick("কাজ", "Action")}</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={`${r.productId}-${r.variantId ?? ""}`}>
                    <Td>
                      <Link href={`/admin/products/${r.productId}`} className="font-medium text-brand-700 hover:underline">
                        {r.name}
                      </Link>
                      {r.label ? <p className="text-xs text-ink-500">{r.label}</p> : null}
                    </Td>
                    <Td className="text-ink-600">{r.sku ?? "—"}</Td>
                    <Td className="text-right tabular-nums">
                      {r.isLow ? <StatusBadge tone={r.stock === 0 ? "danger" : "warning"} label={count(r.stock)} /> : count(r.stock)}
                    </Td>
                    <Td className="text-right text-ink-600 tabular-nums">{count(r.lowStockThreshold)}</Td>
                    <Td className="text-right">
                      {canWrite ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setAdjusting(r)}
                          aria-label={pick(`${r.name}${r.label ? ` ${r.label}` : ""}: স্টক সমন্বয়`, `${r.name}${r.label ? ` ${r.label}` : ""}: adjust stock`)}
                        >
                          <SlidersHorizontal aria-hidden /> {pick("সমন্বয়", "Adjust")}
                        </Button>
                      ) : null}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : null}
      </QueryBoundary>
      {adjusting ? <AdjustDialog row={adjusting} onClose={() => setAdjusting(null)} onDone={list.reload} /> : null}
    </>
  );
}

function MovementsTab({ productId }: { productId?: string }) {
  const [reason, setReason] = useState("");
  const [page, setPage] = useState(1);
  const list = useApiQuery<Page<InventoryMovement>>("/admin/inventory/movements", { productId, reason: reason || undefined, page, pageSize: 25 });
  const data = list.data;
  const { pick, tx, count, dateTime } = useAdminI18n();
  return (
    <>
      <Toolbar>
        <FilterSelect
          label={pick("কারণ", "Reason")}
          value={reason}
          onChange={(v) => {
            setReason(v);
            setPage(1);
          }}
          options={[{ value: "", label: pick("সব", "All") }, ...Object.entries(INVENTORY_REASON).map(([value, label]) => ({ value, label: tx(label) }))]}
        />
        {productId ? (
          <Link href="/admin/inventory" className="text-sm text-brand-700 hover:underline">
            {pick("শুধু একটি পণ্যের ইতিহাস দেখানো হচ্ছে — সব দেখুন", "Showing one product's history only — view all")}
          </Link>
        ) : null}
      </Toolbar>
      <QueryBoundary
        loading={list.loading}
        error={list.error}
        empty={data ? data.items.length === 0 : undefined}
        onRetry={list.reload}
        emptyTitle={pick("কোনো স্টক পরিবর্তনের রেকর্ড নেই", "No stock changes recorded")}
      >
        {data ? (
          <>
            <Table label={pick("স্টক পরিবর্তনের ইতিহাস", "Stock change history")}>
              <thead>
                <tr>
                  <Th>{pick("সময়", "Time")}</Th>
                  <Th>{pick("পণ্য", "Product")}</Th>
                  <Th>{pick("কারণ", "Reason")}</Th>
                  <Th className="text-right">{pick("পরিবর্তন", "Change")}</Th>
                  <Th className="text-right">{pick("পরে স্টক", "Stock after")}</Th>
                  <Th>{pick("রেফারেন্স / নোট", "Reference / note")}</Th>
                  <Th>{pick("কে", "Who")}</Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((m) => (
                  <tr key={m.id}>
                    <Td className="whitespace-nowrap text-ink-600">{dateTime(m.createdAt)}</Td>
                    <Td>
                      {m.product?.name ?? "—"}
                      {m.variant ? <p className="text-xs text-ink-500">{m.variant.label ?? m.variant.sku}</p> : null}
                    </Td>
                    <Td>{tx(INVENTORY_REASON[m.reason] ?? m.reason)}</Td>
                    <Td className={cn("text-right font-medium tabular-nums", m.delta > 0 ? "text-brand-700" : "text-rose-700")}>
                      {m.delta > 0 ? "+" : "−"}
                      {count(Math.abs(m.delta))}
                    </Td>
                    <Td className="text-right tabular-nums">{count(m.resultingStock)}</Td>
                    <Td className="max-w-xs text-ink-600">{[m.referenceId, m.note].filter(Boolean).join(" · ") || "—"}</Td>
                    <Td className="text-ink-600">{m.actor?.fullName ?? pick("সিস্টেম", "System")}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : null}
      </QueryBoundary>
    </>
  );
}

function Inventory() {
  const search = useSearchParams();
  const productId = search.get("productId") ?? undefined;
  const canSeeAlerts = useCan("products:read");
  const { pick } = useAdminI18n();
  const [tab, setTab] = useState<"stock" | "movements" | "alerts">(productId ? "movements" : "stock");
  const tabs: { key: "stock" | "movements" | "alerts"; label: string }[] = [
    { key: "stock", label: pick("স্টক", "Stock") },
    { key: "movements", label: pick("পরিবর্তনের ইতিহাস", "Change history") },
    ...(canSeeAlerts ? [{ key: "alerts" as const, label: pick("স্টক অ্যালার্ট", "Stock alerts") }] : []),
  ];

  return (
    <>
      <PageHeader
        title={pick("ইনভেন্টরি", "Inventory")}
        description={pick("প্রতিটি সমন্বয় ইতিহাসে ও অডিট লগে রেকর্ড হয়।", "Every adjustment is recorded in the history and audit log.")}
      />
      <div role="tablist" aria-label={pick("ইনভেন্টরি", "Inventory")} className="mb-4 flex gap-1 border-b border-border">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            id={`inv-tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls={`inv-panel-${t.key}`}
            onClick={() => setTab(t.key)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              tab === t.key ? "border-brand-600 text-brand-800" : "border-transparent text-ink-600 hover:text-ink-900",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <Card>
        <div role="tabpanel" id={`inv-panel-${tab}`} aria-labelledby={`inv-tab-${tab}`}>
          {/* Each tab mounts fresh, so the history always reflects adjustments made on the stock tab. */}
          {tab === "stock" ? <StockTab /> : null}
          {tab === "movements" ? <MovementsTab productId={productId} /> : null}
          {tab === "alerts" && canSeeAlerts ? <StockAlertsTab /> : null}
        </div>
      </Card>
    </>
  );
}

export function InventoryScreen() {
  return (
    <RequirePermission anyOf={["inventory:read"]}>
      <Inventory />
    </RequirePermission>
  );
}
