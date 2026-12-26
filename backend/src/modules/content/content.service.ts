import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { AppError, type Page as PageOf } from "@/common/contracts";
import type { Prisma } from "@/generated/prisma/client";
import { PrismaService } from "@/prisma/prisma.service";
import { AuditService } from "@/modules/audit/audit.service";
import { mapPrismaError, notFound, paging, toPage } from "../admin-dashboard/admin-common";
import type { AuditContext } from "../admin-dashboard/audit-context";
import {
  BANNER_KEY_PREFIX,
  BLOCK_TYPE_BANNER,
  BLOCK_TYPE_SECTION,
  SECTION_KEY_PREFIX,
  toBanner,
  toSection,
  type BannerData,
  type HeroBanner,
  type HomeSection,
} from "./content-block.mapper";
import type {
  CreateBannerDto,
  CreateHomeSectionDto,
  CreatePageDto,
  PageListQueryDto,
  UpdateBannerDto,
  UpdateHomeSectionDto,
  UpdatePageDto,
} from "./dto/content.dto";
import { DEFAULT_HOME_LAYOUT, isBannerLive, normaliseHomeSectionConfig } from "./home-section-config";
import { RevalidateTags, StorefrontRevalidateService } from "../promotions/storefront-revalidate.service";

const PAGE_WHAT = "পেজটি";
const BANNER_WHAT = "ব্যানারটি";
const SECTION_WHAT = "সেকশনটি";
const SLUG_TAKEN = "এই স্লাগ দিয়ে আগে থেকেই একটি পেজ আছে।";
const KEY_TAKEN = "এই কী দিয়ে আগে থেকেই একটি সেকশন আছে।";

function checkWindow(startsAt: Date | null | undefined, endsAt: Date | null | undefined): void {
  if (startsAt && endsAt && endsAt <= startsAt) {
    const message = "শেষের সময় শুরুর সময়ের পরে হতে হবে।";
    throw new AppError(400, "VALIDATION_FAILED", message, { fieldErrors: { endsAt: message } });
  }
}

const dateOrNull = (v: string | null | undefined): Date | null | undefined =>
  v === undefined ? undefined : v === null ? null : new Date(v);
const changedFields = (dto: object) =>
  Object.entries(dto)
    .filter(([, v]) => v !== undefined)
    .map(([k]) => k);
const pick = <T>(next: T | undefined, prev: T): T => (next === undefined ? prev : next);

@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly revalidate: StorefrontRevalidateService,
  ) {}

  /** Audit every content change and tell the storefront to drop its cached content (best effort, not awaited). */
  private async record(ctx: AuditContext, action: string, entityType: string, entityId: string, metadata?: Record<string, unknown>) {
    await this.audit.record({ ...ctx, action, entityType, entityId, metadata });
    this.revalidate.notify([RevalidateTags.content], action);
  }

  // ---------------- Pages / policies ----------------

  async listPages(q: PageListQueryDto): Promise<PageOf<unknown>> {
    const { page, pageSize, skip, take } = paging(q);
    const where: Prisma.PageWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.q ? { OR: [{ title: { contains: q.q, mode: "insensitive" } }, { slug: { contains: q.q.toLowerCase() } }] } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.page.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        skip,
        take,
        select: { id: true, slug: true, title: true, status: true, publishedAt: true, updatedAt: true, createdAt: true },
      }),
      this.prisma.page.count({ where }),
    ]);
    return toPage(items, total, page, pageSize);
  }

  async getPage(id: string) {
    const page = await this.prisma.page.findUnique({ where: { id } });
    if (!page) throw notFound(PAGE_WHAT);
    return page;
  }

  async getPublishedPage(slug: string) {
    const page = await this.prisma.page.findFirst({
      where: { slug, status: "PUBLISHED" },
      select: { slug: true, title: true, body: true, seoTitle: true, seoDescription: true, publishedAt: true, updatedAt: true },
    });
    if (!page) throw notFound(PAGE_WHAT);
    return page;
  }

  async createPage(dto: CreatePageDto, ctx: AuditContext) {
    const status = dto.status ?? "DRAFT";
    try {
      const page = await this.prisma.page.create({
        data: {
          slug: dto.slug,
          title: dto.title,
          body: dto.body,
          seoTitle: dto.seoTitle ?? null,
          seoDescription: dto.seoDescription ?? null,
          status,
          publishedAt: status === "PUBLISHED" ? new Date() : null,
          updatedById: ctx.actorId,
        },
      });
      await this.record(ctx, "content.page.create", "Page", page.id, { slug: page.slug, status: page.status });
      return page;
    } catch (err) {
      mapPrismaError(err, { uniqueField: "slug", uniqueMessage: SLUG_TAKEN, what: PAGE_WHAT });
    }
  }

  async updatePage(id: string, dto: UpdatePageDto, ctx: AuditContext) {
    const existing = await this.getPage(id);
    const publishing = dto.status === "PUBLISHED" && existing.status !== "PUBLISHED";
    try {
      const page = await this.prisma.page.update({
        where: { id },
        data: {
          slug: dto.slug,
          title: dto.title,
          body: dto.body,
          seoTitle: dto.seoTitle,
          seoDescription: dto.seoDescription,
          status: dto.status,
          ...(publishing ? { publishedAt: new Date() } : {}),
          updatedById: ctx.actorId,
        },
      });
      await this.record(ctx, "content.page.update", "Page", id, { fields: changedFields(dto), status: page.status });
      return page;
    } catch (err) {
      mapPrismaError(err, { uniqueField: "slug", uniqueMessage: SLUG_TAKEN, what: PAGE_WHAT });
    }
  }

  async deletePage(id: string, ctx: AuditContext): Promise<void> {
    const existing = await this.getPage(id);
    await this.prisma.page.delete({ where: { id } });
    await this.record(ctx, "content.page.delete", "Page", id, { slug: existing.slug, title: existing.title });
  }

  // ---------------- Hero banners (ContentBlock type HERO_BANNER) ----------------

  async listBanners(): Promise<HeroBanner[]> {
    const rows = await this.prisma.contentBlock.findMany({
      where: { type: BLOCK_TYPE_BANNER },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    });
    return rows.map(toBanner);
  }

  private async bannerRow(id: string) {
    const row = await this.prisma.contentBlock.findFirst({ where: { id, type: BLOCK_TYPE_BANNER } });
    if (!row) throw notFound(BANNER_WHAT);
    return row;
  }

  async getBanner(id: string): Promise<HeroBanner> {
    return toBanner(await this.bannerRow(id));
  }

  async createBanner(dto: CreateBannerDto, ctx: AuditContext): Promise<HeroBanner> {
    const startsAt = dateOrNull(dto.startsAt) ?? null;
    const endsAt = dateOrNull(dto.endsAt) ?? null;
    checkWindow(startsAt, endsAt);
    const position = dto.position ?? (await this.prisma.contentBlock.count({ where: { type: BLOCK_TYPE_BANNER } }));
    const data: BannerData = {
      subtitle: dto.subtitle ?? null,
      titleEn: dto.titleEn ?? null,
      subtitleEn: dto.subtitleEn ?? null,
      ctaLabelEn: dto.ctaLabelEn ?? null,
      imageUrl: dto.imageUrl,
      mobileImageUrl: dto.mobileImageUrl ?? null,
      linkUrl: dto.linkUrl ?? null,
      ctaLabel: dto.ctaLabel ?? null,
      altText: dto.altText,
    };
    const row = await this.prisma.contentBlock.create({
      data: {
        key: `${BANNER_KEY_PREFIX}${randomUUID()}`,
        type: BLOCK_TYPE_BANNER,
        title: dto.title,
        data: data as unknown as Prisma.InputJsonValue,
        isActive: dto.active ?? true,
        position,
        startsAt,
        endsAt,
      },
    });
    await this.record(ctx, "content.banner.create", "ContentBlock", row.id, { kind: "hero-banner", title: dto.title });
    return toBanner(row);
  }

  async updateBanner(id: string, dto: UpdateBannerDto, ctx: AuditContext): Promise<HeroBanner> {
    const prev = toBanner(await this.bannerRow(id));
    const startsAt = dateOrNull(dto.startsAt);
    const endsAt = dateOrNull(dto.endsAt);
    checkWindow(startsAt === undefined ? dateOrNull(prev.startsAt) : startsAt, endsAt === undefined ? dateOrNull(prev.endsAt) : endsAt);
    const data: BannerData = {
      subtitle: pick(dto.subtitle, prev.subtitle),
      titleEn: pick(dto.titleEn, prev.titleEn),
      subtitleEn: pick(dto.subtitleEn, prev.subtitleEn),
      ctaLabelEn: pick(dto.ctaLabelEn, prev.ctaLabelEn),
      imageUrl: pick(dto.imageUrl, prev.imageUrl),
      mobileImageUrl: pick(dto.mobileImageUrl, prev.mobileImageUrl),
      linkUrl: pick(dto.linkUrl, prev.linkUrl),
      ctaLabel: pick(dto.ctaLabel, prev.ctaLabel),
      altText: pick(dto.altText, prev.altText),
    };
    const row = await this.prisma.contentBlock.update({
      where: { id },
      data: {
        title: dto.title,
        data: data as unknown as Prisma.InputJsonValue,
        isActive: dto.active,
        position: dto.position,
        startsAt,
        endsAt,
      },
    });
    await this.record(ctx, "content.banner.update", "ContentBlock", id, { kind: "hero-banner", fields: changedFields(dto) });
    return toBanner(row);
  }

  async deleteBanner(id: string, ctx: AuditContext): Promise<void> {
    const prev = toBanner(await this.bannerRow(id));
    await this.prisma.contentBlock.delete({ where: { id } });
    await this.record(ctx, "content.banner.delete", "ContentBlock", id, {
      kind: "hero-banner",
      title: prev.title,
      imageUrl: prev.imageUrl,
    });
  }

  async reorderBanners(ids: string[], ctx: AuditContext): Promise<HeroBanner[]> {
    await this.reorder(BLOCK_TYPE_BANNER, ids);
    await this.record(ctx, "content.banner.reorder", "ContentBlock", "hero-banners", { ids });
    return this.listBanners();
  }

  // ---------------- Home sections (ContentBlock type HOME_SECTION) ----------------

  async listSections(): Promise<HomeSection[]> {
    const rows = await this.prisma.contentBlock.findMany({
      where: { type: BLOCK_TYPE_SECTION },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    });
    return rows.map(toSection);
  }

  private async sectionRow(id: string) {
    const row = await this.prisma.contentBlock.findFirst({ where: { id, type: BLOCK_TYPE_SECTION } });
    if (!row) throw notFound(SECTION_WHAT);
    return row;
  }

  async getSection(id: string): Promise<HomeSection> {
    return toSection(await this.sectionRow(id));
  }

  async createSection(dto: CreateHomeSectionDto, ctx: AuditContext): Promise<HomeSection> {
    const config = normaliseHomeSectionConfig(dto.type, dto.config);
    const position = dto.position ?? (await this.prisma.contentBlock.count({ where: { type: BLOCK_TYPE_SECTION } }));
    try {
      const row = await this.prisma.contentBlock.create({
        data: {
          key: `${SECTION_KEY_PREFIX}${dto.key}`,
          type: BLOCK_TYPE_SECTION,
          title: dto.title,
          data: {
            subtitle: dto.subtitle ?? null,
            titleEn: dto.titleEn ?? null,
            subtitleEn: dto.subtitleEn ?? null,
            sectionType: dto.type,
            config,
          } as unknown as Prisma.InputJsonValue,
          isActive: dto.enabled ?? true,
          position,
        },
      });
      await this.record(ctx, "content.section.create", "ContentBlock", row.id, { kind: "home-section", key: dto.key, type: dto.type });
      return toSection(row);
    } catch (err) {
      mapPrismaError(err, { uniqueField: "key", uniqueMessage: KEY_TAKEN, what: SECTION_WHAT });
    }
  }

  async updateSection(id: string, dto: UpdateHomeSectionDto, ctx: AuditContext): Promise<HomeSection> {
    const prev = toSection(await this.sectionRow(id));
    const type = dto.type ?? prev.type;
    const config =
      dto.config !== undefined || dto.type !== undefined ? normaliseHomeSectionConfig(type, dto.config ?? prev.config) : prev.config;
    try {
      const row = await this.prisma.contentBlock.update({
        where: { id },
        data: {
          key: dto.key ? `${SECTION_KEY_PREFIX}${dto.key}` : undefined,
          title: dto.title,
          data: {
            subtitle: pick(dto.subtitle, prev.subtitle),
            titleEn: pick(dto.titleEn, prev.titleEn),
            subtitleEn: pick(dto.subtitleEn, prev.subtitleEn),
            sectionType: type,
            config,
          } as unknown as Prisma.InputJsonValue,
          isActive: dto.enabled,
          position: dto.position,
        },
      });
      await this.record(ctx, "content.section.update", "ContentBlock", id, { kind: "home-section", fields: changedFields(dto) });
      return toSection(row);
    } catch (err) {
      mapPrismaError(err, { uniqueField: "key", uniqueMessage: KEY_TAKEN, what: SECTION_WHAT });
    }
  }

  async deleteSection(id: string, ctx: AuditContext): Promise<void> {
    const prev = toSection(await this.sectionRow(id));
    await this.prisma.contentBlock.delete({ where: { id } });
    await this.record(ctx, "content.section.delete", "ContentBlock", id, { kind: "home-section", key: prev.key });
  }

  async reorderSections(ids: string[], ctx: AuditContext): Promise<HomeSection[]> {
    await this.reorder(BLOCK_TYPE_SECTION, ids);
    await this.record(ctx, "content.section.reorder", "ContentBlock", "home-sections", { ids });
    return this.listSections();
  }

  /**
   * Adds the built-in storefront blocks that are not in the layout yet (idempotent), so the owner can reorder,
   * hide and re-word them. A store without any sections gets the default order; existing sections stay first.
   */
  async ensureDefaultSections(ctx: AuditContext): Promise<HomeSection[]> {
    const existing = await this.listSections();
    const present = new Set(existing.filter((s) => s.type === "BUILTIN").map((s) => String(s.config.block)));
    const missing = DEFAULT_HOME_LAYOUT.filter((d) => !present.has(d.block));
    if (missing.length > 0) {
      const taken = new Set(existing.map((s) => s.key));
      let position = existing.length;
      await this.prisma.$transaction(
        missing.map((d) =>
          this.prisma.contentBlock.create({
            data: {
              key: `${SECTION_KEY_PREFIX}${taken.has(d.key) ? `${d.key}-${randomUUID().slice(0, 6)}` : d.key}`,
              type: BLOCK_TYPE_SECTION,
              title: d.title,
              data: {
                subtitle: null,
                titleEn: null,
                subtitleEn: null,
                sectionType: "BUILTIN",
                config: normaliseHomeSectionConfig("BUILTIN", { block: d.block }),
              } as unknown as Prisma.InputJsonValue,
              isActive: true,
              position: position++,
            },
          }),
        ),
      );
      await this.record(ctx, "content.section.defaults", "ContentBlock", "home-sections", { added: missing.map((d) => d.block) });
    }
    return this.listSections();
  }

  private async reorder(type: string, ids: string[]): Promise<void> {
    if (new Set(ids).size !== ids.length) {
      const message = "একই আইডি একাধিকবার দেওয়া হয়েছে।";
      throw new AppError(400, "VALIDATION_FAILED", message, { fieldErrors: { ids: message } });
    }
    const found = await this.prisma.contentBlock.count({ where: { id: { in: ids }, type } });
    if (found !== ids.length) throw notFound();
    await this.prisma.$transaction(ids.map((id, position) => this.prisma.contentBlock.update({ where: { id }, data: { position } })));
  }

  // ---------------- Public home ----------------

  async getPublicHome(now = new Date()) {
    const [banners, sections] = await Promise.all([
      this.prisma.contentBlock.findMany({
        where: { type: BLOCK_TYPE_BANNER, isActive: true },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      }),
      this.prisma.contentBlock.findMany({
        where: { type: BLOCK_TYPE_SECTION, isActive: true },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      }),
    ]);
    return {
      heroBanners: banners
        .filter((b) => isBannerLive({ active: b.isActive, startsAt: b.startsAt, endsAt: b.endsAt }, now))
        .map(toBanner)
        .map(({ id, title, subtitle, titleEn, subtitleEn, ctaLabelEn, imageUrl, mobileImageUrl, linkUrl, ctaLabel, altText }) => ({
          id,
          title,
          subtitle,
          titleEn,
          subtitleEn,
          ctaLabelEn,
          imageUrl,
          mobileImageUrl,
          linkUrl,
          ctaLabel,
          altText,
        })),
      sections: sections.map(toSection).map(({ id, key, title, subtitle, titleEn, subtitleEn, type, config }) => ({
        id,
        key,
        title,
        subtitle,
        titleEn,
        subtitleEn,
        type,
        config,
      })),
    };
  }
}
