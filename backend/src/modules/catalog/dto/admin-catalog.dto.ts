import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { ToBoolean, ToNumber, Trim } from "../../../common/transforms";
import { SLUG_PATTERN } from "../domain/catalog-query";
import { IMAGE_URL_SHAPE, IsAdminImageUrl } from "../domain/image-url";

const SLUG_MSG = { message: "স্লাগে শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন চলবে" };
/** Shape of an image URL (uploaded media or absolute https). The HOST policy is `IsAdminImageUrl` (MEDIA_ALLOWED_IMAGE_HOSTS). */
export const IMAGE_URL_PATTERN = IMAGE_URL_SHAPE;
const IMAGE_MSG = { message: "ছবির লিংক /media/... অথবা https:// দিয়ে শুরু হতে হবে" };
const MONEY = { maxDecimalPlaces: 2 };

// ───────────── categories ─────────────

export class CreateCategoryDto {
  @Trim() @IsString() @MaxLength(120) @Matches(SLUG_PATTERN, SLUG_MSG) slug!: string;
  @Trim() @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @IsOptional() @Trim() @IsString() @MaxLength(120) nameEn?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @Trim() @IsAdminImageUrl(IMAGE_MSG) image?: string;
  @IsOptional() @Trim() @IsString() @MaxLength(64) icon?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsUUID() parentId?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(64, { each: true }) filterableAttributes?: string[];
  @IsOptional() @IsInt() @Min(0) @Max(100000) order?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @Trim() @IsString() @MaxLength(160) seoTitle?: string;
  @IsOptional() @Trim() @IsString() @MaxLength(320) seoDescription?: string;
}
export class UpdateCategoryDto extends PartialType(CreateCategoryDto) {}

// ───────────── brands ─────────────

export class CreateBrandDto {
  @Trim() @IsString() @MaxLength(120) @Matches(SLUG_PATTERN, SLUG_MSG) slug!: string;
  @Trim() @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @Trim() @IsAdminImageUrl(IMAGE_MSG) logo?: string;
  @IsOptional() @IsBoolean() isFeatured?: boolean;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateBrandDto extends PartialType(CreateBrandDto) {}

// ───────────── products ─────────────

export class VariantOptionDefinitionInput {
  @Trim() @IsString() @Matches(/^[\p{L}\p{N}_-]{1,50}$/u) key!: string;
  @Trim() @IsString() @MinLength(1) @MaxLength(60) label!: string;
  @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @MaxLength(60, { each: true }) values!: string[];
  @IsOptional() @IsObject() swatches?: Record<string, string>;
}

export class VariantInput {
  @ApiPropertyOptional({ description: "Existing variant id (update); omit to create" }) @IsOptional() @IsUUID() id?: string;
  @Trim() @IsString() @MinLength(1) @MaxLength(64) sku!: string;
  @ApiProperty({ example: { color: "কালো", size: "M" } }) @IsObject() options!: Record<string, string>;
  @IsOptional() @Trim() @IsString() @MaxLength(200) label?: string;
  @IsNumber(MONEY) @Min(0) @Max(9_999_999_999) price!: number;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsNumber(MONEY) @Min(0) compareAtPrice?:
    number | null;
  @ApiPropertyOptional({ description: "Initial stock of a NEW variant only; change stock later via /admin/inventory/adjust" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  stock?: number;
  @IsOptional() @Trim() @IsAdminImageUrl(IMAGE_MSG) image?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ImageInput {
  @Trim() @IsAdminImageUrl(IMAGE_MSG) url!: string;
  @IsOptional() @Trim() @IsString() @MaxLength(200) alt?: string;
  @IsOptional() @IsUUID() mediaAssetId?: string;
}

export class AttributeInput {
  @Trim() @IsString() @Matches(/^[\p{L}\p{N}_-]{1,64}$/u) key!: string;
  @Trim() @IsString() @MinLength(1) @MaxLength(120) label!: string;
  @Trim() @IsString() @MinLength(1) @MaxLength(500) value!: string;
  @IsOptional() @IsIn(["STRING", "NUMBER", "BOOLEAN"]) valueType?: "STRING" | "NUMBER" | "BOOLEAN";
  @IsOptional() @Trim() @IsString() @MaxLength(32) unit?: string;
}

export class CreateProductDto {
  @Trim() @IsString() @MaxLength(160) @Matches(SLUG_PATTERN, SLUG_MSG) slug!: string;
  @ApiProperty({ description: "Bengali display name" }) @Trim() @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @IsOptional() @Trim() @IsString() @MaxLength(200) nameEn?: string;
  @IsOptional() @IsString() @MaxLength(20000) description?: string;
  @IsUUID() categoryId!: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsUUID() brandId?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @Trim() @IsString() @MaxLength(64) sku?:
    string | null;
  @ApiProperty({ description: "Taka. With variants this is recalculated as the lowest active variant price." })
  @IsNumber(MONEY)
  @Min(0)
  @Max(9_999_999_999)
  price!: number;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsNumber(MONEY) @Min(0) compareAtPrice?:
    number | null;
  @ApiPropertyOptional({ description: "Initial stock (products without variants, create only)" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  stock?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100000) lowStockThreshold?: number;
  @IsOptional() @IsBoolean() isFeatured?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(50, { each: true }) tags?: string[];
  @IsOptional() @IsInt() @Min(0) @Max(90) deliveryDays?: number;
  @IsOptional() @IsInt() @Min(0) @Max(1_000_000) weightGrams?: number;
  @IsOptional() @Trim() @IsString() @MaxLength(160) seoTitle?: string;
  @IsOptional() @Trim() @IsString() @MaxLength(320) seoDescription?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => VariantOptionDefinitionInput)
  variantOptions?: VariantOptionDefinitionInput[];
  @IsOptional() @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => VariantInput) variants?: VariantInput[];
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ImageInput) images?: ImageInput[];
  @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => AttributeInput) attributes?: AttributeInput[];
}

export class UpdateProductDto extends PartialType(CreateProductDto) {}

export const ADMIN_PRODUCT_STATUSES = ["DRAFT", "ACTIVE", "ARCHIVED"] as const;
export const ADMIN_PRODUCT_SORTS = [
  "-updatedAt",
  "updatedAt",
  "-createdAt",
  "createdAt",
  "name",
  "-name",
  "price",
  "-price",
  "stock",
  "-soldCount",
] as const;

export class AdminProductsQueryDto {
  @IsOptional() @Trim() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsIn(ADMIN_PRODUCT_STATUSES) status?: (typeof ADMIN_PRODUCT_STATUSES)[number];
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsUUID() brandId?: string;
  @IsOptional() @ToBoolean() @IsBoolean() featured?: boolean;
  @IsOptional() @ToBoolean() @IsBoolean() deleted?: boolean;
  @IsOptional() @IsIn(ADMIN_PRODUCT_SORTS) sort?: (typeof ADMIN_PRODUCT_SORTS)[number];
  @IsOptional() @ToNumber() @IsInt() @Min(1) page?: number;
  @IsOptional() @ToNumber() @IsInt() @Min(1) @Max(100) pageSize?: number;
}
