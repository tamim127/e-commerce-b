"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { IS_DEMO } from "@/config/app-mode";
import { authApi } from "@/lib/api/storefront";
import { toast } from "@/lib/toast";
import { useAuthStore } from "@/stores/auth-store";
import { BackendUnavailableError, callApi, errorMessage } from "@/services/backend.service";
import { takeTokenFromUrl } from "./password-schema";
import { useLocale } from "@/lib/i18n/use-locale";

type State = { kind: "working" } | { kind: "done" } | { kind: "failed"; message: string } | { kind: "invalid" };

/** /verify-email?token=… (link from the verification email). Verifies once on load; the token is removed from the URL. */
export function VerifyEmailStatus() {
  const { pick } = useLocale();
  const params = useSearchParams();
  const [token] = useState(() => takeTokenFromUrl(new URLSearchParams(params.toString())));
  const [state, setState] = useState<State>(() => (token ? { kind: "working" } : { kind: "invalid" }));
  const started = useRef(false);
  const status = useAuthStore((s) => s.status);
  const refresh = useAuthStore((s) => s.refresh);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true; // StrictMode/dev double effects must not spend the one-time token twice
    (async () => {
      try {
        if (IS_DEMO) throw new BackendUnavailableError("demo");
        await callApi(() => authApi.verifyEmail(token));
        setState({ kind: "done" });
        void refresh();
      } catch (error) {
        setState({ kind: "failed", message: errorMessage(error) });
      }
    })();
  }, [token, refresh]);

  if (state.kind === "working") return <LoadingSkeleton className="h-32" />;

  if (state.kind === "done") {
    return (
      <div className="flex flex-col items-center gap-3 text-center" role="status">
        <CheckCircle2 className="size-10 text-brand-600" aria-hidden />
        <p className="font-semibold text-ink-900">{pick("ইমেইল যাচাই সম্পন্ন হয়েছে", "Email verified")}</p>
        <Button render={<Link href={status === "authenticated" ? "/account" : "/login"} />} className="bg-brand-600 text-white hover:bg-brand-700">
          {status === "authenticated" ? pick("আমার অ্যাকাউন্ট", "My account") : pick("লগইন করুন", "Sign in")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center" role="alert">
      <XCircle className="size-10 text-danger" aria-hidden />
      <p className="font-semibold text-ink-900">{pick("ইমেইল যাচাই করা যায়নি", "Could not verify your email")}</p>
      <p className="text-sm text-ink-600">
        {state.kind === "invalid"
          ? pick("যাচাইয়ের লিংকটি সঠিক নয়। ইমেইলে পাঠানো সম্পূর্ণ লিংকটি খুলুন।", "This verification link is not valid. Open the full link from the email.")
          : state.message}
      </p>
      {status === "authenticated" ? (
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await callApi(() => authApi.resendVerification());
              toast.success(pick("নতুন যাচাই লিংক পাঠানো হয়েছে", "New verification link sent"));
            } catch (error) {
              toast.error(errorMessage(error));
            }
          }}
        >
          {pick("নতুন লিংক পাঠান", "Send new link")}
        </Button>
      ) : (
        <Button render={<Link href="/login?next=/account" />} variant="outline">{pick("লগইন করে নতুন লিংক চান", "Sign in to request a new link")}</Button>
      )}
    </div>
  );
}
