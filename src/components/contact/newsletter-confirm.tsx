"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { takeTokenFromUrl } from "@/components/auth/password-schema";
import { IS_DEMO } from "@/config/app-mode";
import { newsletterApi } from "@/lib/api/storefront";
import { BackendUnavailableError, callApi, errorMessage } from "@/services/backend.service";

type State = { kind: "working" } | { kind: "done"; email?: string } | { kind: "failed"; message: string };

/** /newsletter/confirm?token=… — confirms the subscription only when the backend says so. */
export function NewsletterConfirm() {
  const params = useSearchParams();
  const [token] = useState(() => takeTokenFromUrl(new URLSearchParams(params.toString())));
  const [state, setState] = useState<State>(() => (token ? { kind: "working" } : { kind: "failed", message: "লিংকটি সঠিক নয়। ইমেইলে পাঠানো সম্পূর্ণ লিংকটি খুলুন।" }));
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    (async () => {
      try {
        if (IS_DEMO) throw new BackendUnavailableError("demo");
        const result = await callApi(() => newsletterApi.confirm(token));
        setState({ kind: "done", email: result.email });
      } catch (error) {
        setState({ kind: "failed", message: errorMessage(error) });
      }
    })();
  }, [token]);

  if (state.kind === "working") return <LoadingSkeleton className="h-32" />;
  const ok = state.kind === "done";
  return (
    <div className="flex flex-col items-center gap-3 text-center" role={ok ? "status" : "alert"}>
      {ok ? <CheckCircle2 className="size-10 text-brand-600" aria-hidden /> : <XCircle className="size-10 text-danger" aria-hidden />}
      <p className="font-semibold text-ink-900">{ok ? "নিউজলেটার সাবস্ক্রিপশন নিশ্চিত হয়েছে" : "সাবস্ক্রিপশন নিশ্চিত করা যায়নি"}</p>
      <p className="text-sm text-ink-600">{ok ? (state.email ? `${state.email} ঠিকানায় অফার ও খবর পাঠানো হবে।` : "এখন থেকে অফার ও খবর পাবেন।") : state.message}</p>
      <Button render={<Link href="/" />} variant="outline">হোমপেজে যান</Button>
    </div>
  );
}
