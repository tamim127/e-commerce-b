import { Inject, Injectable } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import type { Request } from "express";
import { AppError, type AuthenticatedUser, type Page } from "../../common/contracts";
import type { MediaAsset } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService, auditContext } from "../audit/audit.service";
import { MAX_UPLOAD_BYTES, sniffImage } from "./domain/image-sniff";
import { MEDIA_STORAGE, type MediaStorage } from "./media-storage";

export interface UploadedImage {
  buffer: Buffer;
  size: number;
  originalname?: string;
}

export function toMediaDto(m: MediaAsset) {
  return {
    id: m.id,
    url: m.url,
    mimeType: m.mimeType,
    sizeBytes: m.sizeBytes,
    alt: m.alt,
    originalName: m.originalName,
    createdAt: m.createdAt,
  };
}

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(MEDIA_STORAGE) private readonly storage: MediaStorage,
  ) {}

  async upload(file: UploadedImage | undefined, alt: string | undefined, actor: AuthenticatedUser, req: Request) {
    if (!file || !file.buffer || file.size === 0) {
      throw new AppError(400, "VALIDATION_FAILED", "একটি ছবি নির্বাচন করুন", { fieldErrors: { file: "একটি ছবি নির্বাচন করুন" } });
    }
    if (file.size > MAX_UPLOAD_BYTES || file.buffer.length > MAX_UPLOAD_BYTES) {
      throw new AppError(413, "PAYLOAD_TOO_LARGE", "ছবির আকার সর্বোচ্চ ৫ MB হতে পারে");
    }
    const kind = sniffImage(file.buffer);
    if (!kind) throw new AppError(415, "UNSUPPORTED_MEDIA_TYPE", "শুধু JPEG, PNG বা WebP ছবি আপলোড করা যায়");

    const key = `${randomBytes(16).toString("hex")}.${kind.ext}`;
    const sha256 = createHash("sha256").update(file.buffer).digest("hex");
    await this.storage.save(key, file.buffer, kind.mime);
    try {
      const asset = await this.prisma.$transaction(async (tx) => {
        const created = await tx.mediaAsset.create({
          data: {
            storageKey: key,
            url: `/media/${key}`,
            mimeType: kind.mime,
            sizeBytes: file.buffer.length,
            sha256,
            alt: alt?.slice(0, 200) || null,
            originalName: sanitizeName(file.originalname),
            uploadedById: actor.id,
          },
        });
        await this.audit.record(
          {
            actorId: actor.id,
            action: "media.upload",
            entityType: "MediaAsset",
            entityId: created.id,
            metadata: { mimeType: kind.mime, sizeBytes: created.sizeBytes },
            ...auditContext(req),
          },
          tx,
        );
        return created;
      });
      return toMediaDto(asset);
    } catch (err) {
      await this.storage.remove(key); // no orphan files
      throw err;
    }
  }

  async list(page = 1, pageSize = 30): Promise<Page<ReturnType<typeof toMediaDto>>> {
    const [total, rows] = await Promise.all([
      this.prisma.mediaAsset.count(),
      this.prisma.mediaAsset.findMany({ orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    return { items: rows.map(toMediaDto), total, page, pageSize };
  }

  async remove(id: string, actor: AuthenticatedUser, req: Request): Promise<void> {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw new AppError(404, "NOT_FOUND", "ছবিটি পাওয়া যায়নি");
    const url = asset.url;
    const [images, variants, categories, brands, campaigns] = await Promise.all([
      this.prisma.productImage.count({ where: { OR: [{ mediaAssetId: id }, { url }] } }),
      this.prisma.productVariant.count({ where: { imageUrl: url } }),
      this.prisma.category.count({ where: { imageUrl: url } }),
      this.prisma.brand.count({ where: { logoUrl: url } }),
      this.prisma.campaign.count({ where: { imageUrl: url } }),
    ]);
    const uses = images + variants + categories + brands + campaigns;
    if (uses > 0) throw new AppError(409, "CONFLICT", "ছবিটি ব্যবহৃত হচ্ছে; আগে সংশ্লিষ্ট পণ্য/ক্যাটাগরি থেকে সরান", { details: { uses } });
    await this.prisma.$transaction(async (tx) => {
      await tx.mediaAsset.delete({ where: { id } });
      await this.audit.record(
        { actorId: actor.id, action: "media.delete", entityType: "MediaAsset", entityId: id, metadata: { url }, ...auditContext(req) },
        tx,
      );
    });
    await this.storage.remove(asset.storageKey);
  }

  open(key: string) {
    return this.storage.open(key);
  }
}

function sanitizeName(name: string | undefined): string | null {
  if (!name) return null;
  const base = name.split(/[\\/]/).pop() ?? "";
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").trim();
  return clean ? clean.slice(0, 255) : null;
}
