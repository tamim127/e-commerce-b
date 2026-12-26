"use client";

import { useState } from "react";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/forms/form-error";
import { IS_DEMO } from "@/config/app-mode";
import { isMissingEndpoint, stockAlertsApi } from "@/lib/api/features-a08";
import { toast } from "@/lib/toast";
import { callApi, errorMessage } from "@/services/backend.service";
import { useAuthStore } from "@/stores/auth-store";
import { useLocale } from "@/lib/i18n/use-locale";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Feature #16: "স্টকে এলে জানান". Shown on an out-of-stock product. A signed-in customer is notified at the account
 * email; a guest gives an email address. The server stores one alert per product/variant/contact and sends the
 * mail once when stock comes back.
 */
export function BackInStockAlert({
  productId,
  variantId,
}: {
  productId: string;
  variantId?: string | null;
}) {
  const { pick } = useLocale();
  const user = useAuthStore((s) => s.user);
  const signedIn = useAuthStore((s) => s.status === "authenticated");
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (IS_DEMO) return null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = email.trim();
    if (!signedIn && !EMAIL_PATTERN.test(value)) {
      setError(pick("সঠিক ইমেইল ঠিকানা লিখুন", "Please enter a valid email address"));
      return;
    }
    setPending(true);
    setError(null);
    try {
      await callApi(() =>
        stockAlertsApi.create(productId, {
          variantId,
          email: signedIn ? undefined : value,
        }),
      );
      setDone(true);
      toast.success(pick("স্টক এলে আপনাকে ইমেইলে জানানো হবে", "We will email you when it is back in stock"));
      setOpen(false);
    } catch (err) {
      setError(
        isMissingEndpoint(err) ? pick("এই সুবিধাটি এখনো চালু হয়নি", "This feature is not available yet") : errorMessage(err),
      );
    } finally {
      setPending(false);
    }
  };

  if (done) {
    return (
      <p className="flex items-center gap-2 text-sm text-brand-800">
        <BellRing className="size-4" aria-hidden /> {pick("স্টক এলে আপনাকে জানানো হবে", "We will let you know when it is back in stock")}
      </p>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-12 w-full gap-2 text-base"
      >
        <BellRing className="size-4" aria-hidden />
        {pick("স্টকে এলে জানান", "Notify me when back in stock")}
      </Button>
      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={submit} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>{pick("স্টকে এলে জানান", "Notify me when back in stock")}</DialogTitle>
              <DialogDescription>
                {signedIn
                  ? pick(
                      `স্টক ফিরে এলে ${user?.email ?? "আপনার ইমেইলে"} একটি বার্তা পাঠানো হবে।`,
                      `We will send a message to ${user?.email ?? "your email"} when it is back in stock.`,
                    )
                  : pick(
                      "স্টক ফিরে এলে এই ইমেইলে একটি বার্তা পাঠানো হবে। অন্য কোনো বিজ্ঞপ্তি পাঠানো হবে না।",
                      "We will send one message to this email when it is back in stock. No other notifications will be sent.",
                    )}
              </DialogDescription>
            </DialogHeader>
            {signedIn ? null : (
              <div className="space-y-1.5">
                <Label htmlFor="stock-alert-email">{pick("ইমেইল", "Email")}</Label>
                <Input
                  id="stock-alert-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            )}
            {error ? <FormError message={error} /> : null}
            <DialogFooter>
              <Button
                type="submit"
                disabled={pending}
                className="bg-brand-600 text-white hover:bg-brand-700"
              >
                {pending ? pick("অপেক্ষা করুন…", "Please wait…") : pick("জানিয়ে দিন", "Notify me")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
