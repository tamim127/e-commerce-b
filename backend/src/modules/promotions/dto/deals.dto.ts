import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsDateString, IsInt, IsNumber, IsOptional, IsUUID, Max, Min } from "class-validator";

const MONEY = { maxDecimalPlaces: 2 };

/** PUT /admin/deals/today: one product at a deal price for today (Features v2 #14). */
export class SetDailyDealDto {
  @IsUUID() productId!: string;
  @ApiPropertyOptional({ description: "Omit for every variant of the product" }) @IsOptional() @IsUUID() variantId?: string;
  @ApiPropertyOptional({ description: "Taka; must be below the list price" }) @IsNumber(MONEY) @Min(0) dealPrice!: number;
  @ApiPropertyOptional({ description: "Units sold at the deal price; omit for no cap" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100000)
  stockLimit?: number;
  @ApiPropertyOptional({ description: "Defaults to the end of today (Asia/Dhaka)" }) @IsOptional() @IsDateString() endsAt?: string;
}
