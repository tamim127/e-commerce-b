import { cn } from "@/lib/utils";

/** Responsive grid for product cards: 2 columns on phones, up to 5 on wide screens. */
export function ProductGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5", className)}>
      {children}
    </div>
  );
}
