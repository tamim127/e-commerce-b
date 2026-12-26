import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, NotEquals, ValidateIf } from "class-validator";
import { ToBoolean, ToNumber, Trim } from "../../../common/transforms";

export const ADJUST_REASONS = ["ADJUSTMENT", "RESTOCK", "DAMAGE", "RETURN"] as const;
export const ALL_REASONS = ["INITIAL", "ORDER", "ORDER_CANCELLED", "RESTOCK", "ADJUSTMENT", "RETURN", "DAMAGE"] as const;

export class AdjustInventoryDto {
  @IsUUID() productId!: string;

  @ApiPropertyOptional({ description: "Required when the product has variants" })
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiPropertyOptional({ description: "Signed change (e.g. 10 or -2). Give either delta or setTo." })
  @ValidateIf((o: AdjustInventoryDto) => o.setTo === undefined)
  @IsInt()
  @NotEquals(0)
  @Min(-1_000_000)
  @Max(1_000_000)
  delta?: number;

  @ApiPropertyOptional({ description: "Absolute stock after a count. Give either delta or setTo." })
  @ValidateIf((o: AdjustInventoryDto) => o.delta === undefined)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  setTo?: number;

  @IsIn(ADJUST_REASONS) reason!: (typeof ADJUST_REASONS)[number];

  @IsOptional() @Trim() @IsString() @MaxLength(500) note?: string;
}

export class InventoryListQueryDto {
  @IsOptional() @Trim() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @ToBoolean() @IsBoolean() lowStock?: boolean;
  @ApiPropertyOptional({ description: "Override the per-product low-stock threshold" })
  @IsOptional()
  @ToNumber()
  @IsInt()
  @Min(0)
  threshold?: number;
  @IsOptional() @ToNumber() @IsInt() @Min(1) page?: number;
  @IsOptional() @ToNumber() @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class MovementsQueryDto {
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @IsUUID() variantId?: string;
  @IsOptional() @IsIn(ALL_REASONS) reason?: (typeof ALL_REASONS)[number];
  @IsOptional() @Trim() @IsString() @MaxLength(80) reference?: string;
  @IsOptional() @ToNumber() @IsInt() @Min(1) page?: number;
  @IsOptional() @ToNumber() @IsInt() @Min(1) @Max(100) pageSize?: number;
}
