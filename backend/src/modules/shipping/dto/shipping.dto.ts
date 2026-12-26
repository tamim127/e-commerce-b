import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { Trim } from "../../../common/transforms";

const MONEY = { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false } as const;
const MONEY_MSG = { message: "টাকার পরিমাণ সঠিক নয় (সর্বোচ্চ ২ দশমিক)।" };
const MAX_TAKA = 9_999_999_999.99;

export class ShippingRuleInputDto {
  @ApiPropertyOptional({ nullable: true, description: "null = any division" })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(60)
  division?: string | null;

  @ApiPropertyOptional({ nullable: true, description: "null = any district" })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(60)
  district?: string | null;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber(MONEY, MONEY_MSG)
  @Min(0)
  @Max(MAX_TAKA)
  minSubtotal?: number;

  @ApiPropertyOptional({ nullable: true, description: "Exclusive upper bound; null = none" })
  @IsOptional()
  @IsNumber(MONEY, MONEY_MSG)
  @Min(0)
  @Max(MAX_TAKA)
  maxSubtotal?: number | null;

  @ApiProperty()
  @IsNumber(MONEY, MONEY_MSG)
  @Min(0)
  @Max(MAX_TAKA)
  rate!: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(-1000)
  @Max(1000)
  priority?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CreateShippingMethodDto {
  @ApiProperty({ example: "standard" })
  @Trim()
  @Matches(/^[a-z0-9][a-z0-9_-]{1,39}$/, { message: "কোড শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা, - বা _ (২-৪০)।" })
  code!: string;

  @ApiProperty({ example: "স্ট্যান্ডার্ড ডেলিভারি" })
  @Trim()
  @IsString()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(120)
  nameEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty()
  @IsNumber(MONEY, MONEY_MSG)
  @Min(0)
  @Max(MAX_TAKA)
  baseRate!: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber(MONEY, MONEY_MSG)
  @Min(0)
  @Max(MAX_TAKA)
  freeShippingThreshold?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  minDeliveryDays?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  maxDeliveryDays?: number | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  requiresAddress?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000)
  position?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @ApiPropertyOptional({ type: [ShippingRuleInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ShippingRuleInputDto)
  rules?: ShippingRuleInputDto[];
}

/** All fields optional; `rules`, when present, replaces the whole rule set. */
export class UpdateShippingMethodDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(120)
  nameEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber(MONEY, MONEY_MSG)
  @Min(0)
  @Max(MAX_TAKA)
  baseRate?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber(MONEY, MONEY_MSG)
  @Min(0)
  @Max(MAX_TAKA)
  freeShippingThreshold?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  minDeliveryDays?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  maxDeliveryDays?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresAddress?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000)
  position?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @ApiPropertyOptional({ type: [ShippingRuleInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ShippingRuleInputDto)
  rules?: ShippingRuleInputDto[];
}
