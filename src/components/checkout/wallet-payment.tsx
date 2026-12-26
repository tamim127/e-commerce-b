"use client";

import { useState, type ReactNode } from "react";
import { Banknote, Check, CircleAlert, Clock, Copy, CreditCard, ShieldCheck, Smartphone } from "lucide-react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toBengaliDigits } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/services/backend.service";
import { submitPaymentProof } from "@/services/checkout.service";
import type { Order, PaymentProofInfo } from "@/types";

export type WalletKey = "bkash" | "nagad" | "rocket";

interface WalletStyle {
  name: string;
  /** Brand colours (a stylised mark made of text, not the trademarked logo). */
  from: string;
  to: string;
  ussd: string;
}

export const WALLETS: Record<WalletKey, WalletStyle> = {
  bkash: { name: "bKash", from: "#E2136E", to: "#B30F57", ussd: "*247#" },
  nagad: { name: "Nagad", from: "#F7941D", to: "#E5701A", ussd: "*167#" },
  rocket: { name: "Rocket", from: "#8C3494", to: "#6B2572", ussd: "*322#" },
};

export const isWalletKey = (v: string): v is WalletKey => v in WALLETS;
const PROOF_WALLET_FROM_ENUM: Record<PaymentProofInfo["wallet"], WalletKey> = { BKASH: "bkash", NAGAD: "nagad", ROCKET: "rocket" };

/** 01723235799 -> 01723-235799 (easier to read and to type on a phone). */
function groupNumber(n: string): string {
  return n.length > 5 ? `${n.slice(0, 5)}-${n.slice(5)}` : n;
}

/** Brand tile used in payment cards, the wallet picker and the panel header. */
export function WalletMark({ wallet, className }: { wallet: WalletKey; className?: string }) {
  const w = WALLETS[wallet];
  return (
    <span
      aria-hidden
      className={cn("inline-flex h-10 min-w-12 items-center justify-center rounded-xl px-2 text-[13px] font-extrabold tracking-tight text-white shadow-sm", className)}
      style={{ background: `linear-gradient(135deg, ${w.from}, ${w.to})` }}
    >
      {w.name}
    </span>
  );
}

/** Mark for the non-wallet payment choices (cash, card gateway). */
export function PaymentMark({ kind, className }: { kind: "cod" | "gateway"; className?: string }) {
  const Icon = kind === "cod" ? Banknote : CreditCard;
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-10 items-center justify-center rounded-xl text-white shadow-sm",
        kind === "cod" ? "bg-gradient-to-br from-brand-500 to-brand-700" : "bg-gradient-to-br from-sky-500 to-sky-700",
        className,
      )}
    >
      <Icon className="size-5" />
    </span>
  );
}

function CopyChip({ value, label, display }: { value: string; label: string; display?: string }) {
  const { pick } = useLocale();
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      toast.success(pick("কপি হয়েছে", "Copied"));
      window.setTimeout(() => setDone(false), 1800);
    } catch {
      toast.error(pick("কপি করা যায়নি, হাতে লিখে নিন।", "Could not copy, please type it in."));
    }
  }
  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={label}
      className="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-3 py-1.5 font-mono text-[15px] font-bold tracking-wide text-ink-900 shadow-sm transition hover:border-brand-400 hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:outline-none"
    >
      {display ?? value}
      {done ? <Check className="size-4 text-brand-600" aria-hidden /> : <Copy className="size-4 text-ink-400" aria-hidden />}
    </button>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  const { locale } = useLocale();
  return (
    <li className="flex gap-3 text-sm text-ink-700">
      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-ink-900 text-xs font-bold text-white">{locale === "en" ? n : toBengaliDigits(n)}</span>
      <div className="min-w-0 flex-1 space-y-1.5">{children}</div>
    </li>
  );
}

export interface ProofFieldProps {
  senderNumber: UseFormRegisterReturn;
  trxId: UseFormRegisterReturn;
  senderError?: string;
  trxError?: string;
}

/**
 * Send-money instructions and the two fields the customer fills after paying (their number and the TrxID).
 * `mode="full"` pays the whole order; `mode="advance"` pays only the delivery charge of a cash-on-delivery order.
 */
export function WalletPaymentPanel({
  wallet,
  receiver,
  amount,
  mode,
  remaining,
  money,
  fields,
}: {
  wallet: WalletKey;
  receiver: string;
  amount: number;
  mode: "full" | "advance";
  /** advance mode: what the customer still pays in cash on delivery. */
  remaining?: number;
  money: (n: number) => string;
  fields: ProofFieldProps;
}) {
  const { pick } = useLocale();
  const w = WALLETS[wallet];
  return (
    <div className="overflow-hidden rounded-2xl border border-ink-200/80 bg-white shadow-card" data-testid={`wallet-panel-${wallet}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-white" style={{ background: `linear-gradient(135deg, ${w.from}, ${w.to})` }}>
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-white/20 ring-1 ring-white/30">
            <Smartphone className="size-5" aria-hidden />
          </span>
          <div>
            <p className="text-sm leading-tight font-bold">
              {mode === "advance" ? pick(`ডেলিভারি চার্জ আগে পাঠান (${w.name})`, `Send the delivery charge first (${w.name})`) : pick(`${w.name} Send Money করে পেমেন্ট করুন`, `Pay with ${w.name} Send Money`)}
            </p>
            <p className="text-xs text-white/85">{pick(`${w.name} পার্সোনাল অ্যাকাউন্টে`, `To a ${w.name} personal account`)}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-medium tracking-wide text-white/80 uppercase">{pick("পাঠাতে হবে", "Send exactly")}</p>
          <p className="text-2xl leading-none font-extrabold tabular-nums">{money(amount)}</p>
        </div>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        {mode === "advance" && remaining !== undefined ? (
          <p className="rounded-xl bg-brand-50 px-3.5 py-2.5 text-sm text-brand-900">
            {pick(
              `এখন শুধু ডেলিভারি চার্জ ${money(amount)} পাঠান। বাকি ${money(remaining)} পণ্য হাতে পেয়ে নগদে দেবেন।`,
              `Send only the delivery charge ${money(amount)} now. Pay the remaining ${money(remaining)} in cash when the parcel arrives.`,
            )}
          </p>
        ) : null}

        <ol className="space-y-4">
          <Step n={1}>
            <p>{pick(`${w.name} অ্যাপ খুলুন (বা ${w.ussd} ডায়াল করুন) এবং “Send Money” বেছে নিন।`, `Open the ${w.name} app (or dial ${w.ussd}) and choose “Send Money”.`)}</p>
          </Step>
          <Step n={2}>
            <p>{pick("এই নম্বরে পাঠান:", "Send to this number:")}</p>
            <CopyChip value={receiver} display={groupNumber(receiver)} label={pick(`${w.name} নম্বর কপি করুন`, `Copy the ${w.name} number`)} />
          </Step>
          <Step n={3}>
            <p>{pick("টাকার পরিমাণ হুবহু এটি দিন:", "Enter exactly this amount:")}</p>
            <CopyChip value={String(amount)} display={money(amount)} label={pick("পরিমাণ কপি করুন", "Copy the amount")} />
            <p className="text-xs text-ink-500">{pick("Cash Out বা Payment নয়, শুধু Send Money করুন।", "Use Send Money, not Cash Out or Payment.")}</p>
          </Step>
          <Step n={4}>
            <p>{pick("পাঠানোর পর SMS-এ পাওয়া TrxID এবং আপনার নম্বর নিচে লিখুন।", "After sending, enter your number and the TrxID from the confirmation SMS below.")}</p>
          </Step>
        </ol>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="proofSenderNumber" label={pick(`আপনার ${w.name} নম্বর`, `Your ${w.name} number`)} required error={fields.senderError} hint={pick("যে নম্বর থেকে টাকা পাঠিয়েছেন", "The number you sent from")}>
            <Input id="proofSenderNumber" type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" aria-invalid={Boolean(fields.senderError)} {...fields.senderNumber} />
          </FormField>
          <FormField id="proofTrxId" label="TrxID" required error={fields.trxError} hint={pick("SMS-এ “TrxID” এর পাশে থাকে, যেমন 8N7A6D5EE4", "In the SMS next to “TrxID”, e.g. 8N7A6D5EE4")}>
            <Input id="proofTrxId" autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="8N7A6D5EE4" className="font-mono tracking-wider uppercase" aria-invalid={Boolean(fields.trxError)} {...fields.trxId} />
          </FormField>
        </div>

        <p className="flex items-start gap-2 text-xs text-ink-600">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
          <span>
            {mode === "advance"
              ? pick("আমরা TrxID মিলিয়ে দেখে অর্ডার প্রক্রিয়া শুরু করব। ভুল TrxID দিলে অর্ডার আটকে যেতে পারে।", "We check the TrxID before we start on your order. A wrong TrxID can hold it up.")
              : pick("আমরা TrxID মিলিয়ে দেখে অর্ডার নিশ্চিত করব। যাচাই না হওয়া পর্যন্ত অর্ডার “অপেক্ষমাণ” থাকবে।", "We check the TrxID, then confirm your order. Until then it stays “pending”.")}
          </span>
        </p>
      </div>
    </div>
  );
}

/** Wallet chooser for the cash-on-delivery advance. */
export function AdvanceWalletPicker({
  wallets,
  value,
  onChange,
}: {
  wallets: Array<{ method: string; name: string }>;
  value: string;
  onChange: (method: string) => void;
}) {
  const { pick } = useLocale();
  return (
    <div role="radiogroup" aria-label={pick("কোন ওয়ালেটে পাঠাবেন", "Which wallet will you use")} className="flex flex-wrap gap-2">
      {wallets
        .filter((w) => isWalletKey(w.method))
        .map((w) => {
          const active = w.method === value;
          return (
            <button
              key={w.method}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(w.method)}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-2.5 py-2 text-sm font-semibold transition focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:outline-none",
                active ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-ink-200 bg-white hover:border-brand-300",
              )}
            >
              <WalletMark wallet={w.method as WalletKey} className="h-7 min-w-0 rounded-lg px-2 text-[11px]" />
              <span className="sr-only">{w.name}</span>
              {active ? <Check className="size-4 text-brand-600" aria-hidden /> : null}
            </button>
          );
        })}
    </div>
  );
}

const PROOF_TEXT = {
  SUBMITTED: { tone: "waiting", bn: "যাচাইয়ের অপেক্ষায়", en: "Waiting to be checked" },
  VERIFIED: { tone: "success", bn: "যাচাই হয়েছে", en: "Verified" },
  REJECTED: { tone: "problem", bn: "যাচাই করা যায়নি", en: "Could not be verified" },
} as const;

/**
 * Shows the customer's send-money proof(s) of an order and, when staff could not find the payment, lets them send a new TrxID.
 * Used on the checkout result page and the order detail page.
 */
export function PaymentProofCard({ order, onUpdated, money }: { order: Order; onUpdated: (order: Order) => void; money: (n: number) => string }) {
  const { pick } = useLocale();
  const proofs = order.paymentProofs ?? [];
  const latest = proofs[proofs.length - 1];
  const [sender, setSender] = useState(latest?.senderNumber ?? "");
  const [trx, setTrx] = useState("");
  const [wallet, setWallet] = useState<WalletKey>(latest ? PROOF_WALLET_FROM_ENUM[latest.wallet] : "bkash");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!latest) return null;

  const style = PROOF_TEXT[latest.status];
  const w = WALLETS[PROOF_WALLET_FROM_ENUM[latest.wallet]];
  const isAdvance = latest.purpose === "DELIVERY_ADVANCE";
  const tone = { waiting: "border-promo-200 bg-promo-50/70", success: "border-brand-200 bg-brand-50/70", problem: "border-danger/30 bg-danger/5" }[style.tone];
  const Icon = style.tone === "success" ? Check : style.tone === "problem" ? CircleAlert : Clock;

  async function resend() {
    setPending(true);
    setError(null);
    try {
      const updated = await submitPaymentProof(order.orderNumber, { ...(isAdvance ? { wallet } : {}), senderNumber: sender, trxId: trx });
      setTrx("");
      onUpdated(updated);
      toast.success(pick("নতুন TrxID পাঠানো হয়েছে", "New TrxID sent"));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-label={pick("পেমেন্টের তথ্য", "Payment details")} className={cn("rounded-2xl border p-4 text-left sm:p-5", tone)} data-testid="payment-proof-card">
      <div className="flex flex-wrap items-center gap-3">
        <WalletMark wallet={PROOF_WALLET_FROM_ENUM[latest.wallet]} className="h-8 min-w-0 rounded-lg px-2.5 text-[12px]" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink-900">
            {isAdvance ? pick("ডেলিভারি চার্জ অগ্রিম", "Delivery charge in advance") : pick("Send Money পেমেন্ট", "Send Money payment")} · {money(latest.amount)}
          </p>
          <p className="text-xs text-ink-600">
            TrxID <span className="font-mono font-semibold text-ink-900">{latest.trxId}</span> · {pick(`${w.name} থেকে ${latest.senderNumber}`, `from ${latest.senderNumber}`)}
          </p>
        </div>
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", style.tone === "success" ? "bg-brand-600 text-white" : style.tone === "problem" ? "bg-danger text-white" : "bg-promo-600 text-white")}>
          <Icon className="size-3.5" aria-hidden /> {pick(style.bn, style.en)}
        </span>
      </div>

      {latest.status === "SUBMITTED" ? (
        <p className="mt-3 text-sm text-ink-700">
          {isAdvance
            ? pick("আমরা আপনার অগ্রিম TrxID মিলিয়ে দেখছি। যাচাই হলে অর্ডার প্রস্তুত করা শুরু হবে।", "We are checking your advance TrxID. Once it is verified we start preparing your order.")
            : pick("আমরা আপনার TrxID মিলিয়ে দেখছি। যাচাই হলে অর্ডার নিশ্চিত হবে এবং এখানে দেখতে পাবেন।", "We are checking your TrxID. Your order is confirmed once it is verified, and you will see it here.")}
        </p>
      ) : null}

      {latest.status === "REJECTED" ? (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-ink-800">
            {latest.reviewNote ? <span className="font-semibold">{latest.reviewNote}. </span> : null}
            {pick("সঠিক নম্বর ও TrxID দিয়ে আবার পাঠান।", "Please send your number and the correct TrxID again.")}
          </p>
          {isAdvance ? (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={pick("কোন ওয়ালেট", "Which wallet")}>
              {(Object.keys(WALLETS) as WalletKey[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={wallet === k}
                  onClick={() => setWallet(k)}
                  className={cn("rounded-xl border p-1.5 transition", wallet === k ? "border-brand-600 bg-white ring-1 ring-brand-600" : "border-ink-200 bg-white/70")}
                >
                  <WalletMark wallet={k} className="h-7 min-w-0 rounded-lg px-2 text-[11px]" />
                  <span className="sr-only">{WALLETS[k].name}</span>
                </button>
              ))}
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="resendSender" label={pick("আপনার নম্বর", "Your number")} required>
              <Input id="resendSender" type="tel" inputMode="tel" value={sender} onChange={(e) => setSender(e.target.value)} placeholder="01XXXXXXXXX" />
            </FormField>
            <FormField id="resendTrx" label="TrxID" required>
              <Input id="resendTrx" value={trx} onChange={(e) => setTrx(e.target.value)} autoCapitalize="characters" autoComplete="off" className="font-mono tracking-wider uppercase" placeholder="8N7A6D5EE4" />
            </FormField>
          </div>
          {error ? <FormError message={error} /> : null}
          <Button type="button" onClick={() => void resend()} disabled={pending || !sender || !trx} className="bg-brand-600 text-white hover:bg-brand-700">
            {pending ? pick("পাঠানো হচ্ছে…", "Sending…") : pick("আবার পাঠান", "Send again")}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
