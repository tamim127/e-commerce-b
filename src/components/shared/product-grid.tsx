import { cn } from "@/lib/utils";

/** Responsive grid for product cards: 2 columns on phones, up to 5 on wide screens. */
export function ProductGrid({ children, className, rail = false }: { children: React.ReactNode; className?: string; rail?: boolean }) {
  return (
    <div
      className={cn(
        rail
          ? "scrollbar-hide -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 *:w-[46%] *:shrink-0 *:snap-start sm:-mx-6 sm:scroll-px-6 sm:px-6 sm:*:w-[30%] md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 md:pb-0 md:*:w-auto lg:grid-cols-4 xl:grid-cols-5"
          : "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5",
        className,
      )}
    >
      {children}
    </div>
  );
}
