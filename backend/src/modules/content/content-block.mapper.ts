/**
 * Hero banners and home sections are stored as `ContentBlock` rows (A02 schema):
 * - HERO_BANNER: key "hero.<uuid>", title, data { subtitle, imageUrl, mobileImageUrl, linkUrl, ctaLabel, altText }
 * - HOME_SECTION: key "home.section.<sectionKey>", title, data { subtitle, sectionType, config }
 * These mappers turn rows into the API shapes documented in engineering/contracts/api-admin.md.
 */
import type { HomeSectionType } from "./dto/content.dto";

export const BLOCK_TYPE_BANNER = "HERO_BANNER";
export const BLOCK_TYPE_SECTION = "HOME_SECTION";
export const SECTION_KEY_PREFIX = "home.section.";
export const BANNER_KEY_PREFIX = "hero.";

export interface ContentBlockRow {
  id: string;
  key: string;
  type: string;
  title: string | null;
  data: unknown;
  isActive: boolean;
  position: number;
  startsAt: Date | null;
  endsAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BannerData {
  subtitle: string | null;
  titleEn: string | null;
  subtitleEn: string | null;
  ctaLabelEn: string | null;
  imageUrl: string;
  mobileImageUrl: string | null;
  linkUrl: string | null;
  ctaLabel: string | null;
  altText: string;
}

export interface HeroBanner extends BannerData {
  id: string;
  title: string;
  position: number;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HomeSection {
  id: string;
  key: string;
  title: string;
  subtitle: string | null;
  titleEn: string | null;
  subtitleEn: string | null;
  type: HomeSectionType;
  config: Record<string, unknown>;
  position: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);

export function toBanner(row: ContentBlockRow): HeroBanner {
  const d = obj(row.data);
  return {
    id: row.id,
    title: row.title ?? "",
    subtitle: str(d.subtitle),
    titleEn: str(d.titleEn),
    subtitleEn: str(d.subtitleEn),
    ctaLabelEn: str(d.ctaLabelEn),
    imageUrl: str(d.imageUrl) ?? "",
    mobileImageUrl: str(d.mobileImageUrl),
    linkUrl: str(d.linkUrl),
    ctaLabel: str(d.ctaLabel),
    altText: str(d.altText) ?? row.title ?? "",
    position: row.position,
    active: row.isActive,
    startsAt: iso(row.startsAt),
    endsAt: iso(row.endsAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toSection(row: ContentBlockRow): HomeSection {
  const d = obj(row.data);
  return {
    id: row.id,
    key: row.key.startsWith(SECTION_KEY_PREFIX) ? row.key.slice(SECTION_KEY_PREFIX.length) : row.key,
    title: row.title ?? "",
    subtitle: str(d.subtitle),
    titleEn: str(d.titleEn),
    subtitleEn: str(d.subtitleEn),
    type: (str(d.sectionType) ?? "PRODUCT_LIST") as HomeSectionType,
    config: obj(d.config),
    position: row.position,
    enabled: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
