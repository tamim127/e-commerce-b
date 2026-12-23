import { ApiPropertyOptional, OmitType, PartialType } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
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
import { SLUG_PATTERN } from "../../catalog/domain/catalog-query";
import { IMAGE_URL_PATTERN } from "../../catalog/dto/admin-catalog.dto";

const UpperTrim = () => Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim().toUpperCase() : value));
const MONEY = { maxDecimalPlaces: 2 };

export class CreateCouponDto {
  @UpperTrim()
  @IsString()
  @Matches(/^[A-Z0-9_-]{3,40}$/, { message: "কোডে ৩-৪০টি ইংরেজি বড় হাতের অক্ষর, সংখ্যা, - বা _ থাকতে পারে" })
  code!: string;
  @IsIn(["PERCENT", "FIXED", "FREE_SHIPPING"]) type!: "PERCENT" | "FIXED" | "FREE_SHIPPING";
  @ApiPropertyOptional({ description: "PERCENT: 0-100 (exclusive of 0). FIXED: Taka. FREE_SHIPPING: 0 or omitted." })
  @IsOptional()
  @IsNumber(MONEY)
  @Min(0)
  @Max(9_999_999_999)
  value?: number;
  @IsOptional() @IsNumber(MONEY) @Min(0) minSubtotal?: number;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsNumber(MONEY) @Min(0) maxDiscount?:
    number | null;
  @IsOptional() @Trim() @IsString() @MaxLength(300) description?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsDateString() startsAt?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsDateString() expiresAt?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1) usageLimit?: number | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1) perUserLimit?: number | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional({ description: "Only for a customer's first order (default false)" }) @IsOptional() @IsBoolean() firstOrderOnly?: boolean;
  @ApiPropertyOptional({ description: "Shown in the coupon wallet and used for the best-coupon suggestion (default true)" })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}
export class UpdateCouponDto extends PartialType(OmitType(CreateCouponDto, ["code"] as const)) {}

export class CouponsQueryDto {
  @IsOptional() @Trim() @IsString() @MaxLength(40) q?: string;
  @IsOptional() @ToBoolean() @IsBoolean() isActive?: boolean;
  @IsOptional() @ToNumber() @IsInt() @Min(1) page?: number;
  @IsOptional() @ToNumber() @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class ApplyCouponDto {
  @Trim() @IsString() @MinLength(1) @MaxLength(40) code!: string;
}

export class CampaignProductInput {
  @IsUUID() productId!: string;
  @ApiPropertyOptional({ description: "Omit for every variant of the product" }) @IsOptional() @IsUUID() variantId?: string;
  @ApiPropertyOptional({ description: "Taka; must be below the list price. Give salePrice or discountPercent." })
  @ValidateIf((o: CampaignProductInput) => o.discountPercent === undefined)
  @IsNumber(MONEY)
  @Min(0)
  salePrice?: number;
  @ApiPropertyOptional({ description: "Converted to a sale price from the current list price when saved" })
  @ValidateIf((o: CampaignProductInput) => o.salePrice === undefined)
  @IsInt()
  @Min(1)
  @Max(99)
  discountPercent?: number;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1) stockLimit?: number | null;
}

export class CreateCampaignDto {
  @IsIn(["FLASH_SALE", "BANNER"]) type!: "FLASH_SALE" | "BANNER";
  @Trim() @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @Trim()
  @Matches(SLUG_PATTERN)
  @MaxLength(120)
  slug?: string | null;
  @IsOptional() @Trim() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @Trim() @IsString() @MaxLength(300) subtitle?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_o, v) => v !== null) @Trim() @Matches(IMAGE_URL_PATTERN) imageUrl?:
    string | null;
  @ApiPropertyOptional({ nullable: true, description: "Relative storefront path (/category/x) or https URL" })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @Trim()
  @Matches(/^(\/[A-Za-z0-9\-._~/?=&%]*|https:\/\/[^\s"'<>]+)$/)
  @MaxLength(500)
  linkUrl?: string | null;
  @IsDateString() startsAt!: string;
  @IsDateString() endsAt!: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(100000) position?: number;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CampaignProductInput)
  products?: CampaignProductInput[];
}
export class UpdateCampaignDto extends PartialType(CreateCampaignDto) {}

export class CampaignsQueryDto {
  @IsOptional() @IsIn(["FLASH_SALE", "BANNER"]) type?: "FLASH_SALE" | "BANNER";
  @IsOptional() @IsIn(["running", "upcoming", "ended"]) state?: "running" | "upcoming" | "ended";
  @IsOptional() @ToNumber() @IsInt() @Min(1) page?: number;
  @IsOptional() @ToNumber() @IsInt() @Min(1) @Max(100) pageSize?: number;
}
