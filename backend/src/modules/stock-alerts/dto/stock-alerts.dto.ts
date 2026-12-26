import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsEmail, IsIn, IsInt, IsOptional, IsUUID, Max, MaxLength, Min } from "class-validator";
import { ToNumber, Trim } from "../../../common/transforms";

export class SubscribeStockAlertDto {
  @ApiPropertyOptional({ description: "A specific variant; omit for a product without variants or for 'any variant'" })
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiPropertyOptional({ description: "Required for guests; ignored for signed-in customers (the account email is used)" })
  @IsOptional()
  @Trim()
  @MaxLength(254)
  @IsEmail({}, { message: "সঠিক ইমেইল ঠিকানা লিখুন" })
  email?: string;
}

export class AdminStockAlertsQueryDto {
  @IsOptional() @IsIn(["PENDING", "NOTIFIED"]) status?: "PENDING" | "NOTIFIED";
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @ToNumber() @IsInt() @Min(1) page?: number;
  @IsOptional() @ToNumber() @IsInt() @Min(1) @Max(100) pageSize?: number;
}
