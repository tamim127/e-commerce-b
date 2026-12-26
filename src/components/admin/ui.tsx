"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2, RotateCw, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/admin/use-api";
import { useLocale } from "@/lib/i18n/use-locale";
import { useAdminI18n } from "./admin-i18n";

// ---------------- Layout ----------------

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-[28px]">{title}</h1>
        {description ? <p className="mt-1 text-sm text-ink-500">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Card({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-2xl border border-ink-200/60 bg-white p-4 shadow-[0_1px_2px_rgb(23_22_19/0.04),0_8px_24px_-16px_rgb(23_22_19/0.12)] sm:p-5", className)}>
      {title || actions ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          {title ? (
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-ink-900">{title}</h2>
              {description ? <p className="mt-0.5 text-xs text-ink-500">{description}</p> : null}
            </div>
          ) : (
            <span />
          )}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

// ---------------- Status ----------------

const TONES = {
  neutral: "bg-ink-100/80 text-ink-700 ring-ink-200",
  success: "bg-brand-50 text-brand-800 ring-brand-200",
  warning: "bg-amber-50 text-amber-800 ring-amber-200",
  danger: "bg-rose-50 text-rose-800 ring-rose-200",
  info: "bg-sky-50 text-sky-800 ring-sky-200",
} as const;

const DOTS = {
  neutral: "bg-ink-400",
  success: "bg-brand-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  info: "bg-sky-500",
} as const;

export function StatusBadge({ label, tone = "neutral" }: { label: string; tone?: keyof typeof TONES }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset", TONES[tone])}>
      <span className={cn("size-1.5 rounded-full", DOTS[tone])} aria-hidden />
      {label}
    </span>
  );
}

// ---------------- States ----------------

export function LoadingState({ label }: { label?: string }) {
  const { pick } = useLocale();
  return (
    <div role="status" aria-live="polite" className="flex items-center justify-center gap-2 py-12 text-sm text-ink-500">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label ?? pick("লোড হচ্ছে…", "Loading…")}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      <Inbox className="size-8 text-ink-300" aria-hidden />
      <p className="font-medium text-ink-800">{title}</p>
      {description ? <p className="max-w-sm text-sm text-ink-500">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { pick, tx } = useAdminI18n();
  return (
    <div role="alert" className="flex flex-col items-center justify-center gap-3 py-10 text-center">
      <AlertTriangle className="size-8 text-rose-600" aria-hidden />
      <p className="max-w-md text-sm text-ink-700">{tx(errorMessage(error))}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RotateCw aria-hidden /> {pick("আবার চেষ্টা করুন", "Try again")}
        </Button>
      ) : null}
    </div>
  );
}

export function InlineError({ message }: { message?: string | null }) {
  const { tx } = useAdminI18n();
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
      {tx(message)}
    </p>
  );
}

/** Wraps a list/detail body: loading, error, empty, or children. */
export function QueryBoundary({
  loading,
  error,
  empty,
  onRetry,
  emptyTitle,
  emptyDescription,
  emptyAction,
  children,
}: {
  loading: boolean;
  error: unknown;
  empty?: boolean;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  children: ReactNode;
}) {
  const { pick } = useLocale();
  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  if (loading && empty !== false) return <LoadingState />;
  if (empty) return <EmptyState title={emptyTitle ?? pick("কিছু পাওয়া যায়নি", "No results found")} description={emptyDescription} action={emptyAction} />;
  return <>{children}</>;
}

// ---------------- Forms ----------------

const controlClass =
  "w-full min-w-0 rounded-lg border border-input bg-white px-2.5 py-1.5 text-sm text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20";

interface FieldShellProps {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
}

function FieldShell({ id, label, error, hint, required, className, children }: FieldShellProps & { id: string; children: ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-ink-800">
        {label}
        {required ? (
          <span className="text-rose-700" aria-hidden>
            {" "}
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-xs text-ink-500">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-rose-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, error?: string, hint?: string) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

export function TextField({ label, error, hint, required, className, id: idProp, ...props }: FieldShellProps & Omit<ComponentProps<"input">, "className">) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required} className={className}>
      <input
        id={id}
        className={controlClass}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        required={required}
        {...props}
      />
    </FieldShell>
  );
}

export function TextAreaField({ label, error, hint, required, className, id: idProp, ...props }: FieldShellProps & Omit<ComponentProps<"textarea">, "className">) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required} className={className}>
      <textarea
        id={id}
        className={cn(controlClass, "min-h-24")}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        required={required}
        {...props}
      />
    </FieldShell>
  );
}

export function SelectField({
  label,
  error,
  hint,
  required,
  className,
  options,
  id: idProp,
  ...props
}: FieldShellProps & Omit<ComponentProps<"select">, "className"> & { options: { value: string; label: string }[] }) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required} className={className}>
      <select
        id={id}
        className={controlClass}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        required={required}
        {...props}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

export function CheckboxField({ label, hint, ...props }: { label: string; hint?: string } & Omit<ComponentProps<"input">, "type">) {
  const id = useId();
  return (
    <div className="flex items-start gap-2">
      <input id={id} type="checkbox" className="mt-0.5 size-4 rounded border-input accent-brand-600" {...props} />
      <div>
        <label htmlFor={id} className="text-sm font-medium text-ink-800">
          {label}
        </label>
        {hint ? <p className="text-xs text-ink-500">{hint}</p> : null}
      </div>
    </div>
  );
}

// ---------------- Toolbar & pagination ----------------

export function SearchBox({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder?: string; label?: string }) {
  const id = useId();
  const { pick } = useLocale();
  return (
    <div className="relative w-full sm:max-w-xs">
      <label htmlFor={id} className="sr-only">
        {label ?? pick("খুঁজুন", "Search")}
      </label>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
      <input id={id} type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder ?? pick("খুঁজুন…", "Search…")} className={cn(controlClass, "pl-8")} />
    </div>
  );
}

export function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm whitespace-nowrap text-ink-600">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={cn(controlClass, "w-auto")}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">{children}</div>;
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const { pick, count: fmt } = useAdminI18n();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav aria-label={pick("পৃষ্ঠা নির্বাচন", "Pagination")} className="mt-4 flex flex-col items-center justify-between gap-2 text-sm text-ink-600 sm:flex-row">
      <p>
        {pick(`মোট ${fmt(total)}টির মধ্যে ${fmt(from)}–${fmt(to)}`, `${fmt(from)}–${fmt(to)} of ${fmt(total)}`)}
      </p>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={pick("আগের পৃষ্ঠা", "Previous page")}>
          <ChevronLeft aria-hidden /> {pick("আগে", "Previous")}
        </Button>
        <span aria-current="page">
          {fmt(page)} / {fmt(pages)}
        </span>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={pick("পরের পৃষ্ঠা", "Next page")}>
          {pick("পরে", "Next")} <ChevronRight aria-hidden />
        </Button>
      </div>
    </nav>
  );
}

// ---------------- Table ----------------

export function Table({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm [&_tbody_tr:hover_td]:bg-ink-50/60 [&_tbody_tr:last-child_td]:border-b-0" aria-label={label}>
        {children}
      </table>
    </div>
  );
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th scope="col" className={cn("border-b border-ink-200/70 bg-ink-50/70 px-3 py-2.5 text-left text-[11px] font-semibold tracking-wide whitespace-nowrap text-ink-500 uppercase first:rounded-l-lg last:rounded-r-lg", className)}>
      {children}
    </th>
  );
}

export function Td({ children, className, colSpan }: { children?: ReactNode; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={cn("border-b border-ink-100 px-3 py-3 align-middle text-ink-800 transition-colors", className)}>
      {children}
    </td>
  );
}

export function DefinitionList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-xs text-ink-500">{i.label}</dt>
          <dd className="mt-0.5 break-words text-ink-900">{i.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
