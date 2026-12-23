"use client";

import { useState } from "react";
import { Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { PAYMENT_PROVIDER, PAYMENT_STATUS, statusOf, taka } from "@/lib/admin/format";
import { canReconcilePayment, describeReconcile, isRiskHeld, type OrderPayment, type ReconcileResult } from "@/lib/admin/sales-types";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { ConfirmDialog } from "../confirm-dialog";

const statusLabel = (s: string) => statusOf(PAYMENT_STATUS, s).label;

/**
 * Per-payment gateway actions on the order page (A05 `POST /admin/payments/:id/reconcile`, needs payments:read +
 * orders:write; the caller renders this only for staff who hold both).
 * - Reconcile: refreshes the status from the provider (missed IPN, pending refund) and reloads the order.
 * - Accept risk: only for an SSLCommerz payment held for risk; the API re-validates with SSLCommerz first.
 */
export function PaymentActions({ payment, onDone }: { payment: OrderPayment; onDone: () => void }) {
  const m = useMutation();
  const [result, setResult] = useState<ReconcileResult | null>(null);
  const [confirmRisk, setConfirmRisk] = useState(false);
  const riskHeld = isRiskHeld(payment);
  const path = `/admin/payments/${encodeURIComponent(payment.id)}/reconcile`;

  if (!canReconcilePayment(payment)) return <span className="text-xs text-ink-500">—</span>;

  async function reconcile() {
    setResult(null);
    const r = await m.run(() => apiFetch<ReconcileResult>(path, { method: "POST", json: {} }));
    if (!r) return;
    setResult(r);
    toast.success(r.applied?.changed ? "পেমেন্টের অবস্থা হালনাগাদ হয়েছে" : "গেটওয়ের সাথে যাচাই সম্পন্ন");
    onDone();
  }

  async function acceptRisk() {
    // ConfirmDialog keeps itself open with the server message when this throws.
    const r = await apiFetch<ReconcileResult>(path, { method: "POST", json: { acceptRisk: true } });
    setResult(r);
    toast.success(r.applied?.changed ? "ঝুঁকি গ্রহণ করে পেমেন্ট পরিশোধিত হিসেবে চিহ্নিত হয়েছে" : "গেটওয়ে যাচাই সম্পন্ন, অবস্থা অপরিবর্তিত");
    onDone();
  }

  const label = `${PAYMENT_PROVIDER[payment.provider] ?? payment.provider} ${taka(payment.amount)}`;
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-1">
        <Button type="button" size="xs" variant="outline" onClick={reconcile} disabled={m.pending} aria-busy={m.pending} aria-label={`${label}: গেটওয়ের সাথে মিলিয়ে নিন`}>
          {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />} গেটওয়ের সাথে মিলিয়ে নিন
        </Button>
        {riskHeld ? (
          <Button type="button" size="xs" variant="outline" className="text-amber-800" onClick={() => setConfirmRisk(true)} disabled={m.pending} aria-label={`${label}: ঝুঁকি গ্রহণ করে পরিশোধিত করুন`}>
            <ShieldCheck aria-hidden /> ঝুঁকি গ্রহণ করে পরিশোধিত করুন
          </Button>
        ) : null}
      </div>
      {m.error ? (
        <p className="max-w-xs text-right text-xs text-rose-700" role="alert">
          {m.error}
        </p>
      ) : result ? (
        <p className="max-w-xs text-right text-xs text-ink-600" role="status">
          {describeReconcile(result, statusLabel)}
        </p>
      ) : null}
      <ConfirmDialog
        open={confirmRisk}
        onOpenChange={setConfirmRisk}
        title="ঝুঁকি গ্রহণ করে পরিশোধিত করবেন?"
        description="SSLCommerz এই লেনদেনকে ঝুঁকিপূর্ণ হিসেবে চিহ্নিত করেছে। গ্রাহক ও লেনদেন যাচাই করে থাকলে তবেই এগিয়ে যান। সার্ভার আগে SSLCommerz-এর সাথে আবার যাচাই করবে; সফল হলে পেমেন্ট পরিশোধিত হবে।"
        confirmLabel="ঝুঁকি গ্রহণ করুন"
        onConfirm={acceptRisk}
      />
    </div>
  );
}
