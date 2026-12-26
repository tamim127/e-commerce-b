import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsInt, IsOptional, IsUUID, Max, Min } from "class-validator";
import { MAX_LINE_QUANTITY } from "../domain/cart-totals";

export class AddCartItemDto {
  @IsUUID() productId!: string;
  @ApiPropertyOptional({ description: "Required for products with variants" }) @IsOptional() @IsUUID() variantId?: string;
  @IsInt() @Min(1) @Max(MAX_LINE_QUANTITY) quantity!: number;
}

export class UpdateCartItemDto {
  @IsInt() @Min(1) @Max(MAX_LINE_QUANTITY) quantity!: number;
}
