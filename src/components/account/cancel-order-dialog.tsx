"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormError } from "@/components/forms/form-error";
import { invalidateOrders } from "@/hooks/use-orders";
import { orderActionsApi } from "@/lib/api/features-a08";
import { toast } from "@/lib/toast";
import { callApi, errorMessage } from "@/services/backend.service";
import type { Order } from "@/types";
import { useLocale } from "@/lib/i18n/use-locale";

interface CancelOrderDialogProps {
  orderNumber: string;
  /** Guest order access token (x-order-token); omitted for a signed-in owner. */
  token?: string;
  onCancelled: (order: Order) => void;
  className?: string;
}

/**
 * Feature #17: the customer cancels an order before it ships. The server decides whether it is still allowed
 * (`canCancel`), releases stock and coupon use, and records a refund request for staff when money was paid online.
 */
export function CancelOrderDialog({
  orderNumber,
  token,
  onCancelled,
  className,
}: CancelOrderDialogProps) {
  const { pick } = useLocale();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = (next: boolean) => {
    if (pending) return;
    setOpen(next);
    if (!next) setError(null);
  };

  const submit = async () => {
    setPending(true);
    setError(null);
    try {
      const order = await callApi(() =>
        orderActionsApi.cancel(orderNumber, reason, token),
      );
      invalidateOrders();
      setOpen(false);
      onCancelled(order);
      toast(pick("অর্ডারটি বাতিল করা হয়েছে", "Order cancelled"));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className={className ?? "w-full text-danger hover:text-danger"}
      >
        {pick("অর্ডার বাতিল করুন", "Cancel order")}
      </Button>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{pick(`অর্ডার ${orderNumber} বাতিল করবেন?`, `Cancel order ${orderNumber}?`)}</DialogTitle>
            <DialogDescription>
              {pick(
                "শুধু প্রসেসিংয়ের আগের অর্ডার বাতিল করা যায়। পণ্যের স্টক ও কুপন ব্যবহার ফেরত দেওয়া হবে। অনলাইনে টাকা পরিশোধ করা থাকলে ফেরতের অনুরোধ আমাদের টিমের কাছে যাবে।",
                "Only orders that are not yet being processed can be cancelled. Stock and coupon use will be restored. If you paid online, a refund request will go to our team.",
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label
              htmlFor={`cancel-reason-${orderNumber}`}
              className="text-sm font-medium text-ink-800"
            >
              {pick("বাতিলের কারণ (ঐচ্ছিক)", "Reason for cancelling (optional)")}
            </label>
            <textarea
              id={`cancel-reason-${orderNumber}`}
              value={reason}
              maxLength={500}
              rows={3}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
            />
          </div>
          {error ? <FormError message={error} /> : null}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => close(false)}
              disabled={pending}
            >
              {pick("না, রাখুন", "No, keep it")}
            </Button>
            <Button
              onClick={() => void submit()}
              disabled={pending}
              className="bg-danger text-white hover:bg-danger/90"
            >
              {pending ? pick("বাতিল হচ্ছে…", "Cancelling…") : pick("হ্যাঁ, বাতিল করুন", "Yes, cancel it")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
