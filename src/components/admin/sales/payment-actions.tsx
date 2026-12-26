"use client";

import { useState } from "react";
import { Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { PAYMENT_PROVIDER, PAYMENT_STATUS, statusOf } from "@/lib/admin/format";
import { canReconcilePayment, describeReconcile, isRiskHeld, type OrderPayment, type ReconcileResult } from "@/lib/admin/sales-types";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { useAdminI18n } from "../admin-i18n";
import { ConfirmDialog } from "../confirm-dialog";

/**
 * Per-payment gateway actions on the order page (A05 `POST /admin/payments/:id/reconcile`, needs payments:read +
 * orders:write; the caller renders this only for staff who hold both).
 * - Reconcile: refreshes the status from the provider (missed IPN, pending refund) and reloads the order.
 * - Accept risk: only for an SSLCommerz payment held for risk; the API re-validates with SSLCommerz first.
 */
export function PaymentActions({ payment, onDone }: { payment: OrderPayment; onDone: () => void }) {
  const m = useMutation();
  const { pick, tx, taka } = useAdminI18n();
  const statusLabel = (s: string) => tx(statusOf(PAYMENT_STATUS, s).label);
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
    toast.success(
      r.applied?.changed
        ? pick("পেমেন্টের অবস্থা হালনাগাদ হয়েছে", "Payment status updated")
        : pick("গেটওয়ের সাথে যাচাই সম্পন্ন", "Verified with the gateway"),
    );
    onDone();
  }

  async function acceptRisk() {
    // ConfirmDialog keeps itself open with the server message when this throws.
    const r = await apiFetch<ReconcileResult>(path, { method: "POST", json: { acceptRisk: true } });
    setResult(r);
    toast.success(
      r.applied?.changed
        ? pick("ঝুঁকি গ্রহণ করে পেমেন্ট পরিশোধিত হিসেবে চিহ্নিত হয়েছে", "Risk accepted and payment marked as paid")
        : pick("গেটওয়ে যাচাই সম্পন্ন, অবস্থা অপরিবর্তিত", "Gateway check complete, status unchanged"),
    );
    onDone();
  }

  const label = `${tx(PAYMENT_PROVIDER[payment.provider] ?? payment.provider)} ${taka(payment.amount)}`;
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-1">
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={reconcile}
          disabled={m.pending}
          aria-busy={m.pending}
          aria-label={pick(`${label}: গেটওয়ের সাথে মিলিয়ে নিন`, `${label}: check with gateway`)}
        >
          {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />} {pick("গেটওয়ের সাথে মিলিয়ে নিন", "Check with gateway")}
        </Button>
        {riskHeld ? (
          <Button
            type="button"
            size="xs"
            variant="outline"
            className="text-amber-800"
            onClick={() => setConfirmRisk(true)}
            disabled={m.pending}
            aria-label={pick(`${label}: ঝুঁকি গ্রহণ করে পরিশোধিত করুন`, `${label}: accept risk and mark as paid`)}
          >
            <ShieldCheck aria-hidden /> {pick("ঝুঁকি গ্রহণ করে পরিশোধিত করুন", "Accept risk and mark as paid")}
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
        title={pick("ঝুঁকি গ্রহণ করে পরিশোধিত করবেন?", "Accept risk and mark as paid?")}
        description={pick(
          "SSLCommerz এই লেনদেনকে ঝুঁকিপূর্ণ হিসেবে চিহ্নিত করেছে। গ্রাহক ও লেনদেন যাচাই করে থাকলে তবেই এগিয়ে যান। সার্ভার আগে SSLCommerz-এর সাথে আবার যাচাই করবে; সফল হলে পেমেন্ট পরিশোধিত হবে।",
          "SSLCommerz has flagged this transaction as risky. Continue only if you have verified the customer and the transaction. The server will re-check with SSLCommerz first; the payment is marked as paid only if that succeeds.",
        )}
        confirmLabel={pick("ঝুঁকি গ্রহণ করুন", "Accept risk")}
        onConfirm={acceptRisk}
      />
    </div>
  );
}
