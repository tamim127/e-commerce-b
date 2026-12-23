import { Children, cloneElement, isValidElement, type ReactElement } from "react";
import { cn } from "@/lib/utils";

interface FormFieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}

/** Label, control and message wrapper used by every form in the app. */
export function FormField({ id, label, error, hint, required, className, children }: FormFieldProps) {
  // Tie the control to its hint/error and expose "required" to assistive tech (forms use noValidate).
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const only = Children.count(children) === 1 && isValidElement(children) ? (children as ReactElement<Record<string, unknown>>) : null;
  const control = only
    ? cloneElement(only, { "aria-required": required ? true : undefined, "aria-describedby": describedBy ?? only.props["aria-describedby"] })
    : children;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-medium text-ink-800">
        {label}
        {required ? <span className="ml-0.5 text-danger" aria-hidden>*</span> : null}
      </label>
      {control}
      {hint && !error ? <p id={`${id}-hint`} className="text-xs text-ink-500">{hint}</p> : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Shared class for native select and textarea controls, matching the shadcn Input style. */
export const controlClass =
  "h-10 w-full rounded-lg border border-input bg-white/70 px-3 text-sm text-ink-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 aria-[invalid=true]:border-danger disabled:bg-ink-50 disabled:text-ink-400";
