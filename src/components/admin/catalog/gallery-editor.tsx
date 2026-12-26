"use client";

import { useId, useRef, useState } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/admin/use-api";
import { useLocale } from "@/lib/i18n/use-locale";
import { toBengaliDigits } from "@/lib/format";
import { uploadImage } from "../image-upload";

export interface GalleryImage {
  url: string;
  alt: string;
  mediaAssetId: string | null;
}

const MAX_IMAGES = 20;
const MAX_BYTES = 5 * 1024 * 1024;

/** Product gallery: upload several images (POST /admin/media), set alt text, reorder, remove. First image is the cover. */
export function GalleryEditor({ images, onChange, error, defaultAlt }: { images: GalleryImage[]; onChange: (next: GalleryImage[]) => void; error?: string; defaultAlt: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const { pick, locale } = useLocale();
  const num = (n: number) => (locale === "en" ? String(n) : toBengaliDigits(n));

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadError(null);
    const room = MAX_IMAGES - images.length;
    const list = Array.from(files).slice(0, Math.max(0, room));
    if (list.length < files.length) setUploadError(pick(`সর্বোচ্চ ${num(MAX_IMAGES)}টি ছবি রাখা যাবে।`, `You can add up to ${MAX_IMAGES} images.`));
    let next = images;
    for (const file of list) {
      if (file.size > MAX_BYTES) {
        setUploadError(pick(`"${file.name}" ৫ MB-এর বেশি, তাই বাদ দেওয়া হয়েছে।`, `"${file.name}" is over 5 MB, so it was skipped.`));
        continue;
      }
      setPending((n) => n + 1);
      try {
        const media = await uploadImage(file, defaultAlt || undefined);
        next = [...next, { url: media.url, alt: defaultAlt, mediaAssetId: media.id }];
        onChange(next);
      } catch (err) {
        setUploadError(errorMessage(err));
      } finally {
        setPending((n) => n - 1);
      }
    }
    if (input.current) input.current.value = "";
  }

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= images.length) return;
    const next = [...images];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  const shownError = uploadError ?? error;
  return (
    <div className="flex flex-col gap-3">
      {images.length === 0 ? (
        <p className="text-sm text-ink-500">
          {pick("এখনো কোনো ছবি নেই। প্রকাশের আগে অন্তত একটি ছবি লাগবে।", "No images yet. At least one image is needed before publishing.")}
        </p>
      ) : null}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {images.map((img, i) => (
          <li key={`${img.url}-${i}`} className="flex gap-3 rounded-lg border border-border p-2">
            <div className="relative size-20 shrink-0 overflow-hidden rounded-md bg-ink-100">
              <Image src={img.url} alt="" fill unoptimized sizes="80px" className="object-cover" />
              {i === 0 ? <span className="absolute bottom-0 left-0 rounded-tr bg-ink-900/80 px-1 text-[10px] text-white">{pick("কভার", "Cover")}</span> : null}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <label className="text-xs text-ink-600" htmlFor={`${id}-alt-${i}`}>
                {pick(`বিকল্প লেখা (ছবি ${num(i + 1)})`, `Alt text (image ${i + 1})`)}
              </label>
              <input
                id={`${id}-alt-${i}`}
                value={img.alt}
                maxLength={200}
                onChange={(e) => onChange(images.map((x, k) => (k === i ? { ...x, alt: e.target.value } : x)))}
                className="w-full rounded-md border border-input px-2 py-1 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              />
              <div className="flex gap-1">
                <Button type="button" size="icon-xs" variant="outline" onClick={() => move(i, -1)} disabled={i === 0} aria-label={pick(`ছবি ${num(i + 1)} আগে নিন`, `Move image ${i + 1} earlier`)}>
                  <ArrowUp aria-hidden />
                </Button>
                <Button type="button" size="icon-xs" variant="outline" onClick={() => move(i, 1)} disabled={i === images.length - 1} aria-label={pick(`ছবি ${num(i + 1)} পরে নিন`, `Move image ${i + 1} later`)}>
                  <ArrowDown aria-hidden />
                </Button>
                <Button type="button" size="icon-xs" variant="destructive" onClick={() => onChange(images.filter((_, k) => k !== i))} aria-label={pick(`ছবি ${num(i + 1)} সরান`, `Remove image ${i + 1}`)}>
                  <Trash2 aria-hidden />
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div>
        <input
          ref={input}
          id={id}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          className="sr-only"
          onChange={(e) => onFiles(e.target.files)}
          disabled={pending > 0 || images.length >= MAX_IMAGES}
        />
        <label
          htmlFor={id}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-white px-2.5 py-1.5 text-sm font-medium text-ink-800 hover:bg-ink-100 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
        >
          {pending > 0 ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />}
          {pending > 0 ? pick("আপলোড হচ্ছে…", "Uploading…") : pick("ছবি যোগ করুন", "Add images")}
        </label>
        <span className="ml-2 text-xs text-ink-500">{pick("JPG/PNG/WebP, প্রতিটি সর্বোচ্চ ৫ MB", "JPG/PNG/WebP, up to 5 MB each")}</span>
      </div>
      {shownError ? (
        <p role="alert" className="text-xs text-rose-700">
          {shownError}
        </p>
      ) : null}
    </div>
  );
}
