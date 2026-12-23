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

type State = { kind: "working" } | { kind: "done" } | { kind: "failed"; message: string };

/** /verify-email?token=… (link from the verification email). Verifies once on load; the token is removed from the URL. */
export function VerifyEmailStatus() {
  const params = useSearchParams();
  const [token] = useState(() => takeTokenFromUrl(new URLSearchParams(params.toString())));
  const [state, setState] = useState<State>(() => (token ? { kind: "working" } : { kind: "failed", message: "যাচাইয়ের লিংকটি সঠিক নয়। ইমেইলে পাঠানো সম্পূর্ণ লিংকটি খুলুন।" }));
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
        <p className="font-semibold text-ink-900">ইমেইল যাচাই সম্পন্ন হয়েছে</p>
        <Button render={<Link href={status === "authenticated" ? "/account" : "/login"} />} className="bg-brand-600 text-white hover:bg-brand-700">
          {status === "authenticated" ? "আমার অ্যাকাউন্ট" : "লগইন করুন"}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center" role="alert">
      <XCircle className="size-10 text-danger" aria-hidden />
      <p className="font-semibold text-ink-900">ইমেইল যাচাই করা যায়নি</p>
      <p className="text-sm text-ink-600">{state.message}</p>
      {status === "authenticated" ? (
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await callApi(() => authApi.resendVerification());
              toast.success("নতুন যাচাই লিংক পাঠানো হয়েছে");
            } catch (error) {
              toast.error(errorMessage(error));
            }
          }}
        >
          নতুন লিংক পাঠান
        </Button>
      ) : (
        <Button render={<Link href="/login?next=/account" />} variant="outline">লগইন করে নতুন লিংক চান</Button>
      )}
    </div>
  );
}
