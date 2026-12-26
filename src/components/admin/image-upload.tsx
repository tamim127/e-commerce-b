"use client";

import { useId, useRef, useState } from "react";
import Image from "next/image";
import { ImagePlus, Loader2, X } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/admin/use-api";
import { useLocale } from "@/lib/i18n/use-locale";
import { cn } from "@/lib/utils";

export interface UploadedMedia {
  id: string;
  url: string;
}

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/avif";

/** Uploads one image to `POST /admin/media` (multipart field `file`, optional `alt`). The server validates by magic bytes. */
export async function uploadImage(file: File, alt?: string): Promise<UploadedMedia> {
  const body = new FormData();
  body.set("file", file);
  if (alt) body.set("alt", alt.slice(0, 200));
  return apiFetch<UploadedMedia>("/admin/media", { method: "POST", body, timeoutMs: 60_000 });
}

/**
 * Single image picker: shows the current image, uploads a replacement, or clears it. `value` is a URL
 * (`/media/...` from the media library or an absolute https URL).
 */
export function ImageUploadField({
  label,
  value,
  onChange,
  error,
  hint,
  alt,
  required,
}: {
  label: string;
  value: string | null;
  onChange: (url: string | null) => void;
  error?: string;
  hint?: string;
  alt?: string;
  required?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const { pick } = useLocale();

  async function onFile(file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    if (file.size > MAX_BYTES) {
      setUploadError(pick("ছবির আকার সর্বোচ্চ ৫ MB হতে পারে।", "Image size can be up to 5 MB."));
      return;
    }
    setPending(true);
    try {
      const media = await uploadImage(file, alt);
      onChange(media.url);
    } catch (err) {
      setUploadError(errorMessage(err));
    } finally {
      setPending(false);
      if (input.current) input.current.value = "";
    }
  }

  const shownError = uploadError ?? error;
  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="text-sm font-medium text-ink-800">
        {label}
        {required ? <span className="text-rose-700"> *</span> : null}
      </span>
      <div className="flex flex-wrap items-center gap-3">
        <div className={cn("relative flex size-24 items-center justify-center overflow-hidden rounded-lg border border-dashed border-input bg-ink-50", shownError && "border-rose-400")}>
          {value ? (
            // unoptimized: admin preview of a /media upload or an external URL (no optimisation or host whitelist needed).
            <Image src={value} alt="" fill unoptimized sizes="96px" className="object-cover" />
          ) : (
            <ImagePlus className="size-6 text-ink-400" aria-hidden />
          )}
          {pending ? (
            <div className="absolute inset-0 flex items-center justify-center bg-white/70">
              <Loader2 className="size-5 animate-spin text-ink-600" aria-label={pick("আপলোড হচ্ছে", "Uploading")} />
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <input
            ref={input}
            id={id}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            aria-labelledby={`${id}-label`}
            aria-describedby={shownError ? `${id}-error` : hint ? `${id}-hint` : undefined}
            onChange={(e) => onFile(e.target.files?.[0])}
            disabled={pending}
          />
          <label
            htmlFor={id}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-white px-2.5 py-1.5 text-sm font-medium text-ink-800 hover:bg-ink-100 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
          >
            <ImagePlus className="size-4" aria-hidden />
            {value ? pick("ছবি বদলান", "Replace image") : pick("ছবি আপলোড", "Upload image")}
          </label>
          {value ? (
            <button type="button" onClick={() => onChange(null)} className="inline-flex items-center gap-1 text-sm text-rose-700 hover:underline" disabled={pending}>
              <X className="size-3.5" aria-hidden /> {pick("সরান", "Remove")}
            </button>
          ) : null}
        </div>
      </div>
      {hint && !shownError ? (
        <p id={`${id}-hint`} className="text-xs text-ink-500">
          {hint}
        </p>
      ) : null}
      {shownError ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-rose-700">
          {shownError}
        </p>
      ) : null}
    </div>
  );
}
