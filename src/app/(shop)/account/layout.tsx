import { Suspense } from "react";
import { AccountShell } from "@/components/account/account-shell";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="container-page flex-1 py-8">
      <Suspense fallback={<LoadingSkeleton className="h-96" />}>
        <AccountShell>{children}</AccountShell>
      </Suspense>
    </main>
  );
}
