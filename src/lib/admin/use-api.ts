"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch, type ApiRequestOptions } from "@/lib/api/client";
import { ApiError } from "@/types/api";

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApiQueryState<T> {
  data: T | undefined;
  error: ApiError | Error | undefined;
  loading: boolean;
  /** Re-runs the request (e.g. after a mutation or a retry click). */
  reload: () => void;
}

type Query = ApiRequestOptions["query"];

/**
 * Minimal client-side GET with loading / error / reload. `path = null` skips the request.
 * Stale responses are ignored when the path or query changes quickly (search-as-you-type).
 */
export function useApiQuery<T>(path: string | null, query?: Query): ApiQueryState<T> {
  const [nonce, setNonce] = useState(0);
  const serializedQuery = JSON.stringify(query ?? {});
  const requestKey = path === null ? null : `${path}|${serializedQuery}|${nonce}`;
  // Only set from async callbacks; "loading" is derived from whether the latest result matches the current key.
  const [data, setData] = useState<{ key: string; value: T } | null>(null);
  const [failure, setFailure] = useState<{ key: string; error: ApiError | Error } | null>(null);

  useEffect(() => {
    if (path === null || requestKey === null) return;
    const controller = new AbortController();
    apiFetch<T>(path, { query: JSON.parse(serializedQuery) as Query, signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setData({ key: requestKey, value });
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setFailure({ key: requestKey, error: err instanceof Error ? err : new Error(String(err)) });
      });
    return () => controller.abort();
  }, [path, serializedQuery, requestKey]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const error = failure && failure.key === requestKey && data?.key !== requestKey ? failure.error : undefined;
  const loading = requestKey !== null && data?.key !== requestKey && !error;
  // Previous data stays visible while the next page/filter loads (no flicker).
  return { data: data?.value, error, loading, reload };
}

/** User-facing message for any thrown value (ApiError messages are already Bengali and user-safe). */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 403) return err.message || "এই কাজের অনুমতি আপনার নেই।";
    if (err.status === 404) return err.message || "তথ্যটি পাওয়া যায়নি।";
    return err.message;
  }
  if (err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError")) return "সার্ভার সাড়া দিচ্ছে না। আবার চেষ্টা করুন।";
  if (err instanceof TypeError) return "সংযোগে সমস্যা হয়েছে। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।";
  return "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।";
}

export function fieldErrorsOf(err: unknown): Record<string, string> {
  return err instanceof ApiError && err.fieldErrors ? err.fieldErrors : {};
}

export { apiFetch, ApiError };
