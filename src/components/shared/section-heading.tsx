import { cn } from "@/lib/utils";

interface SectionHeadingProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  eyebrow?: React.ReactNode;
  className?: string;
  /** Optional slot rendered on the right, e.g. a "সব দেখুন" link. */
  action?: React.ReactNode;
}

export function SectionHeading({ title, subtitle, eyebrow, className, action }: SectionHeadingProps) {
  return (
    <div className={cn("mb-5 flex items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-1.5 text-sm font-semibold text-brand-700">{eyebrow}</p>
        ) : null}
        <h2 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-[1.7rem]">{title}</h2>
        {subtitle ? <p className="mt-1.5 text-[15px] text-ink-500">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
