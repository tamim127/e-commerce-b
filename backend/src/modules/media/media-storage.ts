import { createReadStream } from "node:fs";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import * as path from "node:path";
import type { Readable } from "node:stream";
import { isSafeStoredName } from "./domain/image-sniff";

/**
 * Where uploaded images live. Local disk now; an S3-compatible implementation only has to provide these
 * three methods (keys are flat `<32 hex>.<ext>` names, validated before any I/O).
 */
export interface MediaStorage {
  readonly kind: string;
  save(key: string, data: Buffer, mimeType: string): Promise<void>;
  open(key: string): Promise<{ stream: Readable; size: number } | null>;
  remove(key: string): Promise<void>;
}

export const MEDIA_STORAGE = Symbol("MEDIA_STORAGE");

export class LocalDiskMediaStorage implements MediaStorage {
  readonly kind = "local";

  constructor(private readonly root: string) {}

  /** Absolute path inside the root, or null for anything that is not a generated name (no traversal possible). */
  private resolve(key: string): string | null {
    if (!isSafeStoredName(key)) return null;
    const full = path.resolve(this.root, key);
    return full.startsWith(path.resolve(this.root) + path.sep) ? full : null;
  }

  async save(key: string, data: Buffer): Promise<void> {
    const full = this.resolve(key);
    if (!full) throw new Error("invalid media key");
    await mkdir(this.root, { recursive: true });
    await writeFile(full, data, { flag: "wx" }); // never overwrite
  }

  async open(key: string): Promise<{ stream: Readable; size: number } | null> {
    const full = this.resolve(key);
    if (!full) return null;
    try {
      const info = await stat(full);
      if (!info.isFile()) return null;
      return { stream: createReadStream(full), size: info.size };
    } catch {
      return null;
    }
  }

  async remove(key: string): Promise<void> {
    const full = this.resolve(key);
    if (full) await rm(full, { force: true });
  }
}
