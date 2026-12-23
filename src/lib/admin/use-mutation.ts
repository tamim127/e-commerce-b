"use client";

import { useCallback, useState } from "react";
import { toast } from "@/lib/toast";
import { errorMessage, fieldErrorsOf } from "./use-api";

export interface MutationState {
  pending: boolean;
  /** Form-level message (shown when the error has no field errors, or in addition to them). */
  error: string | null;
  /** Server field errors keyed by DTO property name (ApiError.fieldErrors). */
  fieldErrors: Record<string, string>;
  reset: () => void;
}

/**
 * Wraps an API call for forms: tracks pending state, maps `ApiError.fieldErrors`, and shows the success toast
 * ONLY after the API resolved. Returns the API result, or undefined when it failed.
 */
export function useMutation(): MutationState & { run: <T>(fn: () => Promise<T>, success?: string) => Promise<T | undefined> } {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const reset = useCallback(() => {
    setError(null);
    setFieldErrors({});
  }, []);

  const run = useCallback(async <T,>(fn: () => Promise<T>, success?: string): Promise<T | undefined> => {
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      const result = await fn();
      if (success) toast.success(success);
      return result;
    } catch (err) {
      const fields = fieldErrorsOf(err);
      setFieldErrors(fields);
      setError(Object.keys(fields).length > 0 ? "কিছু ঘর সঠিকভাবে পূরণ করা হয়নি। নিচের ত্রুটিগুলো দেখুন।" : errorMessage(err));
      return undefined;
    } finally {
      setPending(false);
    }
  }, []);

  return { pending, error, fieldErrors, reset, run };
}
