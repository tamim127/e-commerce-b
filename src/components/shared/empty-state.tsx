import type { LucideIcon } from "lucide-react";
import { PackageOpen } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  title: React.ReactNode;
  /** Use 1 when the empty state is the page's only heading. */
  headingLevel?: 1 | 2;
  description?: React.ReactNode;
  icon?: LucideIcon;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  headingLevel = 2,
  description,
  icon: Icon = PackageOpen,
  action,
  className,
}: EmptyStateProps) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (
    <div
      role="status"
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink-300 bg-white/50 px-6 py-14 backdrop-blur-md text-center",
        className,
      )}
    >
      <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        <Icon className="size-7" aria-hidden />
      </span>
      <Heading className="text-base font-semibold [overflow-wrap:anywhere] text-ink-900">{title}</Heading>
      {description ? <p className="mt-1 max-w-sm text-sm [overflow-wrap:anywhere] text-ink-500">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
