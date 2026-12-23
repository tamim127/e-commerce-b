import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError } from "@/types/api";

/**
 * Copy an API validation error's `fieldErrors` onto react-hook-form fields. Server keys are DTO property
 * names; `keyMap` translates the ones that differ from the form's field names (e.g. `shippingAddress.district`
 * -> `district`). Unknown keys are ignored. Returns true when at least one field error was applied, so the
 * caller can skip the generic form-level message.
 */
export function applyFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
  keyMap: Record<string, string> = {},
): boolean {
  if (!(error instanceof ApiError) || !error.fieldErrors) return false;
  let applied = false;
  for (const [rawKey, message] of Object.entries(error.fieldErrors)) {
    const key = keyMap[rawKey] ?? rawKey.split(".").pop() ?? rawKey;
    if (!fields.includes(key) || !message) continue;
    setError(key as Path<T>, { type: "server", message: String(message) }, { shouldFocus: !applied });
    applied = true;
  }
  return applied;
}
