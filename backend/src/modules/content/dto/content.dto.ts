import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { PageQueryDto } from "../../admin-dashboard/admin-common";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
const emptyToNull = ({ value }: { value: unknown }) => {
  if (typeof value !== "string") return value;
  const t = value.trim();
  return t === "" ? null : t;
};
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLUG_MSG = "শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন ব্যবহার করুন।";
/** Image references: an absolute http(s) URL or a path served by the media module (`/media/...`). */
export const IMAGE_URL_RE = /^(https?:\/\/\S+|\/media\/\S+)$/;
/** Links: internal path (`/category/x`) or absolute http(s) URL. */
export const LINK_RE = /^(\/(?!\/)\S*|https?:\/\/\S+)$/;

// ---------- Pages / policies ----------

export const PAGE_STATUSES = ["DRAFT", "PUBLISHED"] as const;
export type PageStatusValue = (typeof PAGE_STATUSES)[number];

export class CreatePageDto {
  @ApiProperty({ example: "return-policy" })
  @Transform(trim)
  @IsString()
  @Matches(SLUG_RE, { message: SLUG_MSG })
  @MaxLength(80)
  slug: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: "শিরোনাম দিন।" })
  @MaxLength(160, { message: "শিরোনাম ১৬০ অক্ষরের মধ্যে রাখুন।" })
  title: string;

  @ApiProperty({ description: "Plain text / Markdown. Rendered as text by the storefront (never as raw HTML)." })
  @IsString()
  @MaxLength(50000, { message: "লেখাটি অনেক বড়।" })
  body: string;

  @ApiPropertyOptional() @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(70, { message: "৭০ অক্ষরের মধ্যে রাখুন।" }) seoTitle?:
    string | null;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(200, { message: "২০০ অক্ষরের মধ্যে রাখুন।" })
  seoDescription?: string | null;

  @ApiPropertyOptional({ enum: PAGE_STATUSES, default: "DRAFT" })
  @IsOptional()
  @IsIn(PAGE_STATUSES as unknown as string[], { message: "অবস্থা বেছে নিন।" })
  status?: PageStatusValue;
}

export class UpdatePageDto extends PartialType(CreatePageDto) {}

export class PageListQueryDto extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(100) q?: string;
  @ApiPropertyOptional({ enum: PAGE_STATUSES }) @IsOptional() @IsIn(PAGE_STATUSES as unknown as string[]) status?: PageStatusValue;
}

// ---------- Hero banners ----------

export class CreateBannerDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(1, { message: "শিরোনাম দিন।" }) @MaxLength(120) title: string;
  @ApiPropertyOptional() @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(200) subtitle?: string | null;
  @ApiPropertyOptional({ description: "English title (shown when the visitor picks English)" })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(120)
  titleEn?: string | null;
  @ApiPropertyOptional() @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(200) subtitleEn?: string | null;
  @ApiPropertyOptional() @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(40) ctaLabelEn?: string | null;

  @ApiProperty({ description: "URL returned by POST /admin/media, or an absolute https URL" })
  @Transform(trim)
  @IsString()
  @Matches(IMAGE_URL_RE, { message: "ছবি আপলোড করুন বা সঠিক ছবির লিংক দিন।" })
  @MaxLength(500)
  imageUrl: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @Matches(IMAGE_URL_RE, { message: "সঠিক ছবির লিংক দিন।" })
  @MaxLength(500)
  mobileImageUrl?: string | null;

  @ApiPropertyOptional({ example: "/category/electronics" })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @Matches(LINK_RE, { message: "লিংক / দিয়ে বা https:// দিয়ে শুরু করুন।" })
  @MaxLength(500)
  linkUrl?: string | null;

  @ApiPropertyOptional() @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(40) ctaLabel?: string | null;
  @ApiProperty({ description: "Alternative text for screen readers" })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: "ছবির বিকল্প লেখা দিন।" })
  @MaxLength(200)
  altText: string;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10000) position?: number;
  @ApiPropertyOptional({ default: true }) @IsOptional() @IsBoolean() active?: boolean;
  @ApiPropertyOptional() @IsOptional() @Transform(emptyToNull) @IsDateString({}, { message: "সঠিক তারিখ দিন।" }) startsAt?: string | null;
  @ApiPropertyOptional() @IsOptional() @Transform(emptyToNull) @IsDateString({}, { message: "সঠিক তারিখ দিন।" }) endsAt?: string | null;
}

export class UpdateBannerDto extends PartialType(CreateBannerDto) {}

// ---------- Home sections ----------

export const HOME_SECTION_TYPES = ["PRODUCT_LIST", "CATEGORY_GRID", "RICH_TEXT", "BUILTIN", "PROMO_BANNER"] as const;
export type HomeSectionType = (typeof HOME_SECTION_TYPES)[number];

export class CreateHomeSectionDto {
  @ApiProperty({ example: "new-arrivals" })
  @Transform(trim)
  @IsString()
  @Matches(SLUG_RE, { message: SLUG_MSG })
  @MaxLength(60)
  key: string;
  @ApiProperty() @Transform(trim) @IsString() @MinLength(1, { message: "শিরোনাম দিন।" }) @MaxLength(120) title: string;
  @ApiPropertyOptional() @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(200) subtitle?: string | null;
  @ApiPropertyOptional() @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(120) titleEn?: string | null;
  @ApiPropertyOptional() @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(200) subtitleEn?: string | null;
  @ApiProperty({ enum: HOME_SECTION_TYPES })
  @IsIn(HOME_SECTION_TYPES as unknown as string[], { message: "সেকশনের ধরন বেছে নিন।" })
  type: HomeSectionType;

  @ApiProperty({
    description:
      "PRODUCT_LIST: {source: featured|new|bestseller|deals|category|manual, categorySlug?, productIds?, limit}; CATEGORY_GRID: {categorySlugs?, limit}; RICH_TEXT: {body, bodyEn?}; BUILTIN: {block, heading?, headingEn?, body?, bodyEn?, items?}; PROMO_BANNER: {imageUrl, mobileImageUrl?, linkUrl?, heading?, headingEn?, text?, textEn?, ctaLabel?, ctaLabelEn?, align, theme}",
  })
  @IsObject()
  config: Record<string, unknown>;

  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10000) position?: number;
  @ApiPropertyOptional({ default: true }) @IsOptional() @IsBoolean() enabled?: boolean;
}

export class UpdateHomeSectionDto extends PartialType(CreateHomeSectionDto) {}

export class ReorderDto {
  @ApiProperty({ type: [String], description: "Ids in the desired display order" })
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID("all", { each: true })
  ids: string[];
}
