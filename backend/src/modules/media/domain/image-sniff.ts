/* Image type detection by magic bytes (never trust the client's Content-Type or file extension). */

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export type ImageKind = { ext: "jpg" | "png" | "webp"; mime: "image/jpeg" | "image/png" | "image/webp" };

export function sniffImage(buf: Buffer): ImageKind | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: "png", mime: "image/png" };
  }
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}

/** Stored names are `<32 hex>.<ext>`; anything else (including `..`, slashes) is rejected. */
export const STORED_NAME_PATTERN = /^[a-f0-9]{32}\.(jpg|png|webp)$/;

export function isSafeStoredName(name: string): boolean {
  return STORED_NAME_PATTERN.test(name);
}

export function mimeForStoredName(name: string): string | null {
  if (!isSafeStoredName(name)) return null;
  const ext = name.slice(name.lastIndexOf(".") + 1);
  return ext === "jpg" ? "image/jpeg" : ext === "png" ? "image/png" : "image/webp";
}
