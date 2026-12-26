"use client";

import { useState } from "react";
import { Check, Copy, PackageCheck, Truck, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDateBn } from "@/lib/date";
import type { ShipmentInfo, ShipmentStatus } from "@/types";

/** Steps the customer sees, in order; a parcel status maps to how far along it is. */
const STEPS = [
  { key: "booked", label: "কুরিয়ারে বুকিং হয়েছে" },
  { key: "picked", label: "কুরিয়ার পার্সেল নিয়েছে" },
  { key: "out", label: "ডেলিভারির জন্য বের হয়েছে" },
  { key: "delivered", label: "পৌঁছে গেছে" },
] as const;

const PROGRESS: Record<ShipmentStatus, number> = {
  CREATED: 0,
  PICKUP_PENDING: 0,
  IN_TRANSIT: 1,
  HOLD: 1,
  OUT_FOR_DELIVERY: 2,
  DELIVERED: 3,
  PARTIALLY_DELIVERED: 3,
  RETURNING: 1,
  RETURNED: 1,
  CANCELLED: 0,
  UNKNOWN: 0,
};

const PROBLEM: Partial<Record<ShipmentStatus, string>> = {
  HOLD: "কুরিয়ার পার্সেলটি সাময়িকভাবে হোল্ডে রেখেছে। প্রয়োজনে কুরিয়ার বা আমাদের সাথে যোগাযোগ করুন।",
  RETURNING: "পার্সেলটি আমাদের কাছে ফেরত আসছে। বিস্তারিত জানতে আমাদের সাথে যোগাযোগ করুন।",
  RETURNED: "পার্সেলটি আমাদের কাছে ফেরত এসেছে।",
  CANCELLED: "এই পার্সেল বুকিং বাতিল হয়েছে। নতুন বুকিং হলে এখানে দেখা যাবে।",
};

/**
 * Courier parcel progress for the customer (tracking page, my order). Shows the courier, its tracking number, a step
 * bar and the courier's own messages. `live` = the socket is following this order (changes appear without reload).
 */
export function ShipmentTracker({ shipment, live }: { shipment: ShipmentInfo; live?: boolean }) {
  const [copied, setCopied] = useState(false);
  const progress = PROGRESS[shipment.status] ?? 0;
  const problem = PROBLEM[shipment.status];
  const events = [...shipment.events].reverse();

  return (
    <section aria-labelledby="shipment-heading" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="shipment-heading" className="flex items-center gap-2 font-bold text-ink-900">
            <Truck className="size-5 text-brand-600" aria-hidden /> পার্সেলের অবস্থা
          </h3>
          <p className="mt-1 text-sm text-ink-600">
            কুরিয়ার: <span className="font-medium text-ink-900">{shipment.courierName}</span>
          </p>
          <div className="mt-1 flex items-center gap-2 text-sm text-ink-600">
            <span>ট্র্যাকিং নম্বর:</span>
            <span className="font-mono font-semibold text-ink-900">{shipment.trackingId}</span>
            <button
              type="button"
              className="inline-flex size-8 items-center justify-center rounded-lg text-ink-500 hover:bg-ink-100 hover:text-ink-900"
              aria-label={copied ? "কপি হয়েছে" : "ট্র্যাকিং নম্বর কপি করুন"}
              onClick={() => {
                void navigator.clipboard?.writeText(shipment.trackingId).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                });
              }}
            >
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            </button>
          </div>
        </div>
        {live ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800" title="পরিবর্তন হলে নিজে থেকেই হালনাগাদ হবে">
            <span className="relative flex size-2" aria-hidden>
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand-500 opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2 rounded-full bg-brand-600" />
            </span>
            লাইভ
          </span>
        ) : null}
      </div>

      {shipment.sandbox ? (
        <p className="rounded-xl bg-promo-50 p-3 text-xs text-promo-800">পরীক্ষামূলক বুকিং: এই পার্সেলটি কুরিয়ারের টেস্ট সিস্টেমে আছে, আসলে পাঠানো হয়নি।</p>
      ) : null}

      <p className="text-sm">
        এখনকার অবস্থা: <span className="font-semibold text-ink-900">{shipment.statusLabel}</span>
        <span className="text-ink-500"> · {formatDateBn(shipment.updatedAt)}</span>
      </p>

      {problem ? (
        <p className="flex items-start gap-2 rounded-xl bg-ink-100 p-3 text-sm text-ink-800">
          <Undo2 className="mt-0.5 size-4 shrink-0" aria-hidden /> {problem}
        </p>
      ) : (
        <ol className="grid grid-cols-4 gap-2" aria-label="পার্সেলের অগ্রগতি">
          {STEPS.map((step, i) => {
            const done = i <= progress;
            return (
              <li key={step.key} className="flex flex-col gap-1.5" aria-current={i === progress ? "step" : undefined}>
                <span className={cn("h-1.5 rounded-full", done ? "bg-brand-600" : "bg-ink-200")} aria-hidden />
                <span className={cn("text-xs leading-snug", done ? "font-semibold text-ink-900" : "text-ink-500")}>
                  {i === STEPS.length - 1 && done ? <PackageCheck className="mr-1 inline size-3.5 text-brand-600" aria-hidden /> : null}
                  {step.label}
                  <span className="sr-only">{done ? " (সম্পন্ন)" : " (বাকি)"}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {events.length > 0 ? (
        <div>
          <h4 className="mb-2 text-sm font-semibold text-ink-800">কুরিয়ারের হালনাগাদ</h4>
          <ol className="space-y-2 border-l border-ink-200 pl-4">
            {events.map((e, i) => (
              <li key={`${e.at}-${i}`} className="relative text-sm">
                <span className={cn("absolute -left-[21px] top-1.5 size-2 rounded-full", i === 0 ? "bg-brand-600" : "bg-ink-300")} aria-hidden />
                <p className={cn(i === 0 ? "font-medium text-ink-900" : "text-ink-700")}>{e.label}</p>
                <p className="text-xs text-ink-500">{formatDateBn(e.at)}</p>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}
