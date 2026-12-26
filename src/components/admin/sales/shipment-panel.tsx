"use client";

import { useMemo, useState } from "react";
import { RefreshCw, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { dateTime, taka } from "@/lib/admin/format";
import { useApiQuery } from "@/lib/admin/use-api";
import { useStaffShipmentUpdates } from "@/lib/realtime";
import { toast } from "@/lib/toast";
import { ConfirmDialog } from "../confirm-dialog";
import { Card, ErrorState, InlineError, LoadingState, SelectField, StatusBadge, TextAreaField, TextField } from "../ui";

type Tone = "neutral" | "success" | "warning" | "danger" | "info";

interface CourierInfo {
  code: "REDX" | "STEADFAST";
  configured: boolean;
  canCreate: boolean;
  sandbox: boolean;
  supportsCancel: boolean;
  supportsAreas: boolean;
}
interface CourierOverview {
  couriers: CourierInfo[];
  defaultWeightGrams: number;
  webhooks: { redx: boolean; steadfast: boolean };
}
interface Area {
  id: number;
  name: string;
  postCode: number | null;
  district: string | null;
  division: string | null;
}
export interface AdminShipment {
  id: string;
  courier: "REDX" | "STEADFAST";
  courierName: string;
  trackingId: string;
  consignmentId: string | null;
  sandbox: boolean;
  status: string;
  statusLabel: string;
  courierStatus: string | null;
  isActive: boolean;
  codAmount: number;
  deliveryCharge: number | null;
  deliveryArea: string | null;
  weightGrams: number;
  lastSyncedAt: string | null;
  createdAt: string;
  events: Array<{ status: string | null; label: string; at: string; source: string; courierStatus: string | null }>;
}

const COURIER_LABEL: Record<string, string> = { REDX: "RedX", STEADFAST: "Steadfast" };
const STATUS_TONE: Record<string, Tone> = {
  CREATED: "info",
  PICKUP_PENDING: "info",
  IN_TRANSIT: "info",
  OUT_FOR_DELIVERY: "warning",
  HOLD: "warning",
  DELIVERED: "success",
  PARTIALLY_DELIVERED: "warning",
  RETURNING: "danger",
  RETURNED: "danger",
  CANCELLED: "neutral",
  UNKNOWN: "neutral",
};
const SOURCE_LABEL: Record<string, string> = { CREATE: "বুকিং", WEBHOOK: "কুরিয়ার (ওয়েবহুক)", POLL: "স্বয়ংক্রিয় যাচাই", MANUAL: "স্টাফ" };

interface Props {
  orderNumber: string;
  orderStatus: string;
  paymentMethod: string;
  paymentStatus: string;
  total: number;
  canWrite: boolean;
  /** The order itself changed (status moves with the parcel): reload the order view too. */
  onOrderChanged: () => void;
}

/**
 * Courier parcel for an order: book (RedX / Steadfast), follow status (live over the staff socket), refresh, cancel.
 * Steadfast booking stays disabled unless the owner switches it on in the server environment (real account, no sandbox).
 */
export function ShipmentPanel({ orderNumber, orderStatus, paymentMethod, paymentStatus, total, canWrite, onOrderChanged }: Props) {
  const base = `/admin/orders/${encodeURIComponent(orderNumber)}/shipments`;
  const list = useApiQuery<AdminShipment[]>(base);
  const overview = useApiQuery<CourierOverview>("/admin/courier");
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const live = useStaffShipmentUpdates((n) => {
    if (n.toUpperCase() === orderNumber.toUpperCase()) {
      list.reload();
      onOrderChanged();
    }
  });

  const shipments = list.data ?? [];
  const active = shipments.find((s) => s.isActive) ?? null;
  const bookable = (orderStatus === "CONFIRMED" || orderStatus === "PROCESSING") && !active;

  async function refresh() {
    setBusy(true);
    try {
      await apiFetch(`${base}/refresh`, { method: "POST" });
      list.reload();
      onOrderChanged();
      toast.success("কুরিয়ার থেকে সর্বশেষ অবস্থা আনা হয়েছে।");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "হালনাগাদ করা যায়নি।");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          <Truck className="size-4" aria-hidden /> কুরিয়ার / পার্সেল
          {live ? <StatusBadge tone="success" label="লাইভ" /> : null}
        </span>
      }
      actions={
        active ? (
          <Button size="sm" variant="outline" onClick={() => void refresh()} disabled={busy} aria-label="কুরিয়ার থেকে অবস্থা হালনাগাদ করুন">
            <RefreshCw className={busy ? "animate-spin" : undefined} aria-hidden /> হালনাগাদ
          </Button>
        ) : null
      }
    >
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState />
      ) : (
        <div className="flex flex-col gap-4">
          {active ? <ShipmentDetails shipment={active} /> : null}

          {active && canWrite && active.status !== "DELIVERED" && active.status !== "PARTIALLY_DELIVERED" ? (
            <Button variant="outline" size="sm" className="self-start" onClick={() => setConfirmCancel(true)}>
              পার্সেল বাতিল করুন
            </Button>
          ) : null}

          {!active && bookable && canWrite ? (
            overview.data ? (
              <BookingForm
                base={base}
                overview={overview.data}
                paymentMethod={paymentMethod}
                paymentStatus={paymentStatus}
                total={total}
                onBooked={() => {
                  list.reload();
                  onOrderChanged();
                }}
              />
            ) : overview.error ? (
              <ErrorState error={overview.error} onRetry={overview.reload} />
            ) : (
              <LoadingState />
            )
          ) : null}

          {!active && !bookable ? (
            <p className="text-sm text-ink-500">
              {shipments.length === 0 ? "শুধু নিশ্চিত বা প্রস্তুত হচ্ছে এমন অর্ডার কুরিয়ারে পাঠানো যায়।" : "এই অর্ডারে এখন কোনো চালু পার্সেল নেই।"}
            </p>
          ) : null}

          {shipments.filter((s) => !s.isActive).length > 0 ? (
            <details className="text-sm">
              <summary className="cursor-pointer text-ink-600">আগের পার্সেল ({shipments.filter((s) => !s.isActive).length})</summary>
              <ul className="mt-2 flex flex-col gap-1">
                {shipments
                  .filter((s) => !s.isActive)
                  .map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-2">
                      <span className="font-mono">{s.trackingId}</span>
                      <span className="text-ink-500">{COURIER_LABEL[s.courier] ?? s.courier}</span>
                      <StatusBadge tone={STATUS_TONE[s.status] ?? "neutral"} label={s.statusLabel} />
                      <span className="text-xs text-ink-500">{dateTime(s.createdAt)}</span>
                    </li>
                  ))}
              </ul>
            </details>
          ) : null}
        </div>
      )}

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="পার্সেল বাতিল করবেন?"
        description={
          active?.courier === "STEADFAST"
            ? "Steadfast এ API দিয়ে বাতিল করা যায় না: এখানে বাতিল করলে শুধু আমাদের সিস্টেমে বাতিল হবে, Steadfast প্যানেল থেকেও বাতিল করতে হবে।"
            : "কুরিয়ারকে বাতিলের অনুরোধ পাঠানো হবে। এরপর নতুন পার্সেল বুক করা যাবে।"
        }
        confirmLabel="বাতিল নিশ্চিত করুন"
        onConfirm={async () => {
          await apiFetch(`${base}/cancel`, { method: "POST", json: { reason: cancelReason.trim() || "স্টাফ বাতিল করেছেন" } });
          toast.success("পার্সেল বাতিল হয়েছে।");
          setCancelReason("");
          list.reload();
        }}
      >
        <TextAreaField label="বাতিলের কারণ" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} maxLength={200} rows={2} />
      </ConfirmDialog>
    </Card>
  );
}

function ShipmentDetails({ shipment: s }: { shipment: AdminShipment }) {
  const events = [...s.events].reverse();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={STATUS_TONE[s.status] ?? "neutral"} label={s.statusLabel} />
        {s.sandbox ? <StatusBadge tone="warning" label="স্যান্ডবক্স (টেস্ট)" /> : null}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-ink-500">কুরিয়ার</dt>
        <dd>{COURIER_LABEL[s.courier] ?? s.courier}</dd>
        <dt className="text-ink-500">ট্র্যাকিং</dt>
        <dd className="font-mono">{s.trackingId}</dd>
        {s.consignmentId ? (
          <>
            <dt className="text-ink-500">কনসাইনমেন্ট</dt>
            <dd className="font-mono">{s.consignmentId}</dd>
          </>
        ) : null}
        <dt className="text-ink-500">সংগ্রহ (COD)</dt>
        <dd className="tabular-nums">{taka(s.codAmount)}</dd>
        {s.deliveryCharge !== null ? (
          <>
            <dt className="text-ink-500">কুরিয়ার চার্জ</dt>
            <dd className="tabular-nums">{taka(s.deliveryCharge)}</dd>
          </>
        ) : null}
        {s.deliveryArea ? (
          <>
            <dt className="text-ink-500">এলাকা</dt>
            <dd>{s.deliveryArea}</dd>
          </>
        ) : null}
        <dt className="text-ink-500">ওজন</dt>
        <dd>{s.weightGrams} গ্রাম</dd>
        <dt className="text-ink-500">কুরিয়ার কোড</dt>
        <dd className="font-mono text-xs">{s.courierStatus ?? "—"}</dd>
        <dt className="text-ink-500">শেষ যাচাই</dt>
        <dd>{s.lastSyncedAt ? dateTime(s.lastSyncedAt) : "—"}</dd>
      </dl>
      {events.length > 0 ? (
        <ol className="relative flex flex-col gap-2 border-l border-border pl-4">
          {events.map((e, i) => (
            <li key={`${e.at}-${i}`} className="text-sm">
              <span className="absolute -left-1 mt-1.5 size-2 rounded-full bg-brand-500" aria-hidden />
              <p className="text-ink-900">{e.label}</p>
              <p className="text-xs text-ink-500">
                {dateTime(e.at)} · {SOURCE_LABEL[e.source] ?? e.source}
              </p>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

function BookingForm({
  base,
  overview,
  paymentMethod,
  paymentStatus,
  total,
  onBooked,
}: {
  base: string;
  overview: CourierOverview;
  paymentMethod: string;
  paymentStatus: string;
  total: number;
  onBooked: () => void;
}) {
  const usable = overview.couriers.filter((c) => c.configured);
  const firstBookable = usable.find((c) => c.canCreate)?.code ?? "";
  const [courier, setCourier] = useState<string>(firstBookable);
  const info = overview.couriers.find((c) => c.code === courier);
  const defaultCod = paymentMethod === "cod" && paymentStatus !== "PAID" ? total : 0;
  const [cod, setCod] = useState(String(defaultCod));
  const [weight, setWeight] = useState(String(overview.defaultWeightGrams));
  const [note, setNote] = useState("");
  const [areaId, setAreaId] = useState("");
  const [areaQuery, setAreaQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const areas = useApiQuery<Area[]>(info?.supportsAreas ? "/admin/courier/areas" : null, { courier });

  const matches = useMemo(() => {
    const q = areaQuery.trim().toLowerCase();
    const all = areas.data ?? [];
    const filtered = q ? all.filter((a) => `${a.name} ${a.district ?? ""} ${a.postCode ?? ""}`.toLowerCase().includes(q)) : all;
    return filtered.slice(0, 200);
  }, [areas.data, areaQuery]);
  const area = (areas.data ?? []).find((a) => String(a.id) === areaId);

  if (usable.length === 0) {
    return <p className="text-sm text-ink-500">কোনো কুরিয়ারের API সেট করা নেই। সার্ভারের পরিবেশে RedX/Steadfast কী বসাতে হবে।</p>;
  }

  function validate(): boolean {
    const c = Number(cod);
    const w = Number(weight);
    if (!courier || !info?.canCreate) return setError("বুকিং করা যায় এমন কুরিয়ার বেছে নিন।"), false;
    if (!Number.isFinite(c) || c < 0) return setError("সংগ্রহের টাকা সঠিক লিখুন।"), false;
    if (!Number.isInteger(w) || w < 50 || w > 30000) return setError("ওজন ৫০ থেকে ৩০,০০০ গ্রামের মধ্যে লিখুন।"), false;
    if (info.supportsAreas && !area) return setError("ডেলিভারির এলাকা বেছে নিন।"), false;
    setError(null);
    return true;
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (validate()) setConfirm(true);
      }}
    >
      <SelectField
        label="কুরিয়ার"
        value={courier}
        onChange={(e) => {
          setCourier(e.target.value);
          setAreaId("");
        }}
        options={[
          { value: "", label: "বেছে নিন" },
          ...usable.map((c) => ({
            value: c.code,
            label: `${COURIER_LABEL[c.code]}${c.sandbox ? " (স্যান্ডবক্স)" : ""}${c.canCreate ? "" : " — বুকিং বন্ধ"}`,
          })),
        ]}
      />
      {info && !info.canCreate ? (
        <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
          {info.code === "STEADFAST"
            ? "Steadfast আসল অ্যাকাউন্ট, স্যান্ডবক্স নেই: এখান থেকে বুকিং বন্ধ রাখা আছে। চালু করতে সার্ভারে STEADFAST_CREATE_ENABLED=true লাগবে।"
            : "এই কুরিয়ারে বুকিং বন্ধ।"}
        </p>
      ) : null}
      {info?.sandbox ? <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">স্যান্ডবক্স: পার্সেলটি টেস্ট সিস্টেমে তৈরি হবে, কেউ পিকআপ করবে না।</p> : null}

      {info?.supportsAreas ? (
        areas.error ? (
          <ErrorState error={areas.error} onRetry={areas.reload} />
        ) : (
          <div className="flex flex-col gap-2">
            <TextField label="এলাকা খুঁজুন" value={areaQuery} onChange={(e) => setAreaQuery(e.target.value)} placeholder="যেমন: Mirpur, 1216" />
            <SelectField
              label="ডেলিভারির এলাকা"
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              options={[
                { value: "", label: areas.data ? `বেছে নিন (${matches.length})` : "লোড হচ্ছে…" },
                ...matches.map((a) => ({ value: String(a.id), label: `${a.name}${a.district ? `, ${a.district}` : ""}${a.postCode ? ` (${a.postCode})` : ""}` })),
              ]}
            />
          </div>
        )
      ) : null}

      <TextField
        label="সংগ্রহ করতে হবে (৳)"
        type="number"
        min={0}
        step="1"
        inputMode="numeric"
        value={cod}
        onChange={(e) => setCod(e.target.value)}
        hint={defaultCod > 0 ? "ক্যাশ অন ডেলিভারি: অর্ডারের মোট টাকা।" : "অগ্রিম পরিশোধিত: সাধারণত ০।"}
      />
      <TextField label="ওজন (গ্রাম)" type="number" min={50} max={30000} step="1" inputMode="numeric" value={weight} onChange={(e) => setWeight(e.target.value)} />
      <TextAreaField label="রাইডারের জন্য নির্দেশনা (ঐচ্ছিক)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} rows={2} />
      <InlineError message={error} />
      <Button type="submit" disabled={!info?.canCreate}>
        <Truck aria-hidden /> কুরিয়ারে বুক করুন
      </Button>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        destructive={false}
        title="পার্সেল বুক করবেন?"
        description={`${COURIER_LABEL[courier] ?? courier}${info?.sandbox ? " (স্যান্ডবক্স)" : ""}: সংগ্রহ ${taka(Number(cod) || 0)}, ওজন ${weight} গ্রাম${area ? `, এলাকা ${area.name}` : ""}। বুক করলে অর্ডারটি "প্রস্তুত হচ্ছে" অবস্থায় যাবে।`}
        confirmLabel="বুক করুন"
        onConfirm={async () => {
          await apiFetch(base, {
            method: "POST",
            json: {
              courier,
              codAmount: Number(cod),
              weightGrams: Number(weight),
              ...(area ? { deliveryAreaId: area.id, deliveryArea: area.name } : {}),
              ...(note.trim() ? { note: note.trim() } : {}),
            },
          });
          toast.success("পার্সেল বুক হয়েছে।");
          onBooked();
        }}
      />
    </form>
  );
}
