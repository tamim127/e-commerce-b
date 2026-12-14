import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Generic block skeleton. Pass a className to set its size. */
export function LoadingSkeleton({ className }: { className?: string }) {
  return <Skeleton className={cn("rounded-xl bg-ink-200/70", className)} aria-hidden />;
}

/** Placeholder matching the shape of a product card. */
export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl bg-white p-3 shadow-card" aria-hidden>
      <LoadingSkeleton className="aspect-square w-full" />
      <div className="mt-3 space-y-2">
        <LoadingSkeleton className="h-4 w-4/5" />
        <LoadingSkeleton className="h-3 w-2/5" />
        <LoadingSkeleton className="h-5 w-1/3" />
      </div>
    </div>
  );
}
