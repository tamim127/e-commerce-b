"use client";

import { useState } from "react";
import { Check, Copy, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api/client";
import type { AdminPaymentProof } from "@/lib/admin/sales-types";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { useAdminI18n } from "../admin-i18n";
import { Card, InlineError, StatusBadge, TextAreaField } from "../ui";

const WALLET_NAME: Record<string, string> = { BKASH: "bKash", NAGAD: "Nagad", ROCKET: "Rocket" };
const WALLET_COLOR: Record<string, string> = { BKASH: "#E2136E", NAGAD: "#F7941D", ROCKET: "#8C3494" };

function CopyText({ value }: { value: string }) {
  const { pick } = useAdminI18n();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        } catch {
          toast.error(pick("কপি করা যায়নি", "Could not copy"));
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-md bg-ink-100 px-2 py-0.5 font-mono text-[13px] font-semibold text-ink-900 hover:bg-ink-200"
      aria-label={pick(`${value} কপি করুন`, `Copy ${value}`)}
    >
      {value}
      {done ? <Check className="size-3.5 text-brand-600" aria-hidden /> : <Copy className="size-3.5 text-ink-400" aria-hidden />}
    </button>
  );
}

/**
 * bKash / Nagad / Rocket "send money" proofs of an order (full payment, or the delivery-charge advance of a COD order).
 * Staff check the TrxID and amount in the wallet app, then Verify (a full payment becomes PAID and confirms the order)
 * or Reject (the customer can send a new TrxID). Needs payments:read + orders:write, like the gateway check.
 */
export function PaymentProofsCard({ proofs, canReview, onDone }: { proofs: AdminPaymentProof[]; canReview: boolean; onDone: () => void }) {
  const { pick, taka, dateTime } = useAdminI18n();
  const verify = useMutation();
  const reject = useMutation();
  const [rejecting, setRejecting] = useState<AdminPaymentProof | null>(null);
  const [note, setNote] = useState("");
  const waiting = proofs.filter((p) => p.status === "SUBMITTED").length;

  async function doVerify(p: AdminPaymentProof) {
    const r = await verify.run(
      () => apiFetch(`/admin/payments/proofs/${encodeURIComponent(p.id)}/verify`, { method: "POST", json: {} }),
      p.purpose === "FULL_PAYMENT" ? pick("পেমেন্ট যাচাই হয়েছে, অর্ডার নিশ্চিত", "Payment verified, order confirmed") : pick("অগ্রিম ডেলিভারি চার্জ যাচাই হয়েছে", "Delivery advance verified"),
    );
    if (r !== undefined) onDone();
  }

  async function doReject() {
    if (!rejecting) return;
    const r = await reject.run(
      () => apiFetch(`/admin/payments/proofs/${encodeURIComponent(rejecting.id)}/reject`, { method: "POST", json: { note: note.trim() || undefined } }),
      pick("পেমেন্ট বাতিল করা হয়েছে, গ্রাহক নতুন TrxID দিতে পারবেন", "Payment rejected, the customer can send a new TrxID"),
    );
    if (r !== undefined) {
      setRejecting(null);
      setNote("");
      onDone();
    }
  }

  return (
    <Card
      title={pick("সেন্ড মানি পেমেন্ট (বিকাশ / নগদ / রকেট)", "Send-money payments (bKash / Nagad / Rocket)")}
      description={waiting > 0 ? pick(`${waiting}টি যাচাইয়ের অপেক্ষায়`, `${waiting} waiting to be checked`) : undefined}
    >
      <p className="mb-3 rounded-xl bg-ink-50 px-3.5 py-2.5 text-xs text-ink-600">
        {pick(
          "ওয়ালেট অ্যাপে TrxID, পরিমাণ ও প্রেরকের নম্বর মিলিয়ে দেখুন। মিললে “যাচাই করুন” চাপুন, না মিললে “বাতিল করুন”।",
          "Match the TrxID, amount and sender number in the wallet app. If they match press “Verify”, otherwise “Reject”.",
        )}
      </p>
      <ul className="space-y-3">
        {proofs.map((p) => (
          <li key={p.id} className="rounded-xl border border-ink-200/70 p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md px-2 py-0.5 text-xs font-bold text-white" style={{ background: WALLET_COLOR[p.wallet] ?? "#444" }}>
                {WALLET_NAME[p.wallet] ?? p.wallet}
              </span>
              <span className="text-sm font-semibold text-ink-900">
                {p.purpose === "FULL_PAYMENT" ? pick("পুরো পেমেন্ট", "Full payment") : pick("ডেলিভারি চার্জ অগ্রিম", "Delivery charge advance")} · {taka(p.amount)}
              </span>
              <StatusBadge
                tone={p.status === "VERIFIED" ? "success" : p.status === "REJECTED" ? "danger" : "warning"}
                label={p.status === "VERIFIED" ? pick("যাচাই হয়েছে", "Verified") : p.status === "REJECTED" ? pick("বাতিল", "Rejected") : pick("যাচাইয়ের অপেক্ষায়", "Waiting")}
              />
              <span className="ml-auto text-xs text-ink-500">{dateTime(p.createdAt)}</span>
            </div>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-ink-500">TrxID</dt>
                <dd>
                  <CopyText value={p.trxId} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-500">{pick("প্রেরকের নম্বর", "Sender number")}</dt>
                <dd>
                  <CopyText value={p.senderNumber} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-500">{pick("আপনার নম্বর (প্রাপক)", "Your number (receiver)")}</dt>
                <dd className="font-mono text-[13px]">{p.receiverNumber}</dd>
              </div>
            </dl>
            {p.reviewNote ? <p className="mt-2 text-xs text-ink-600">{pick("নোট: ", "Note: ")}{p.reviewNote}</p> : null}
            {canReview && p.status === "SUBMITTED" ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => void doVerify(p)} disabled={verify.pending} aria-busy={verify.pending}>
                  {verify.pending ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />} {pick("যাচাই করুন", "Verify")}
                </Button>
                <Button size="sm" variant="outline" className="text-rose-700" onClick={() => setRejecting(p)} disabled={verify.pending}>
                  <X aria-hidden /> {pick("বাতিল করুন", "Reject")}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="mt-3">
        <InlineError message={verify.error} />
      </div>

      <Dialog open={rejecting !== null} onOpenChange={(o) => !o && !reject.pending && setRejecting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{pick("পেমেন্টটি বাতিল করবেন?", "Reject this payment?")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-ink-600">
            {pick("গ্রাহক এখানে কারণটি দেখবেন এবং নতুন করে TrxID পাঠাতে পারবেন।", "The customer sees the reason and can send a new TrxID.")}
          </p>
          <TextAreaField label={pick("কারণ (ঐচ্ছিক)", "Reason (optional)")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} placeholder={pick("যেমন: TrxID পাওয়া যায়নি", "e.g. TrxID not found")} />
          <InlineError message={reject.error} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejecting(null)} disabled={reject.pending}>
              {pick("ফিরে যান", "Back")}
            </Button>
            <Button variant="destructive" onClick={() => void doReject()} disabled={reject.pending}>
              {reject.pending ? <Loader2 className="animate-spin" aria-hidden /> : null} {pick("বাতিল করুন", "Reject")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
